import "server-only";
import type { Address } from "@solana/kit";
import { and, eq, sql } from "drizzle-orm";
import { db } from "./db";
import { manufacturers, products, tags, user } from "./db/schema";
import { setStolen, transferTag, type ChainDeps } from "./solana/chain";
import { custodialWallet, walletAddressOf } from "./wallets";

/** What a shopper owns: tags whose owner is their wallet. */
export async function ownedProducts(userId: string) {
  const address = await walletAddressOf(userId);
  if (!address) return [];
  return db
    .select({
      tagId: tags.id,
      serial: tags.serial,
      uid: tags.uid,
      status: tags.status,
      product: products.name,
      imageUrl: products.imageUrl,
      brand: manufacturers.name,
    })
    .from(tags)
    .innerJoin(products, eq(tags.productId, products.id))
    .innerJoin(manufacturers, eq(tags.manufacturerId, manufacturers.id))
    .where(eq(tags.ownerAddress, address))
    .orderBy(products.name);
}

/** One product the shopper owns, with what its own page shows; null if it isn't theirs. */
export async function ownedProduct(userId: string, tagId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(tagId)) return null;
  const address = await walletAddressOf(userId);
  if (!address) return null;
  const [row] = await db
    .select({
      tagId: tags.id,
      serial: tags.serial,
      uid: tags.uid,
      status: tags.status,
      onchainAddress: tags.onchainAddress,
      product: products.name,
      description: products.description,
      sku: products.sku,
      imageUrl: products.imageUrl,
      brand: manufacturers.name,
    })
    .from(tags)
    .innerJoin(products, eq(tags.productId, products.id))
    .innerJoin(manufacturers, eq(tags.manufacturerId, manufacturers.id))
    .where(and(eq(tags.id, tagId), eq(tags.ownerAddress, address)))
    .limit(1);
  return row ?? null;
}

type Result = { ok: true } | { ok: false; error: string };

/** The tag, if this user's wallet owns it and it's on Solana. */
async function ownedTag(userId: string, tagId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(tagId)) return null;
  const address = await walletAddressOf(userId);
  if (!address) return null;
  const [row] = await db
    .select({ tag: tags, manufacturerAddress: manufacturers.onchainAddress })
    .from(tags)
    .innerJoin(manufacturers, eq(tags.manufacturerId, manufacturers.id))
    .where(and(eq(tags.id, tagId), eq(tags.ownerAddress, address)))
    .limit(1);
  return row && row.tag.onchainAddress && row.manufacturerAddress ? row : null;
}

/** Hands a product to another AuthLink account, found by email. */
export async function transferProduct(input: { userId: string; tagId: string; toEmail: string }, deps: ChainDeps): Promise<Result> {
  const owned = await ownedTag(input.userId, input.tagId);
  if (!owned) return { ok: false, error: "You don’t own that product." };
  if (owned.tag.status !== "active") return { ok: false, error: "A product reported stolen can’t be transferred. Clear the report first." };

  const email = input.toEmail.trim().toLowerCase();
  const [recipient] = await db.select({ id: user.id }).from(user).where(eq(sql`lower(${user.email})`, email)).limit(1);
  if (!recipient) return { ok: false, error: "No AuthLink account uses that email. Ask them to create one first." };
  if (recipient.id === input.userId) return { ok: false, error: "That’s your own account." };

  const from = await custodialWallet(input.userId);
  const to = await custodialWallet(recipient.id);
  await transferTag(deps, from.signer, owned.tag.onchainAddress as Address, to.address);
  await db.update(tags).set({ ownerAddress: to.address }).where(eq(tags.id, owned.tag.id));
  return { ok: true };
}

export async function reportStolen(input: { userId: string; tagId: string; stolen: boolean }, deps: ChainDeps): Promise<Result> {
  const owned = await ownedTag(input.userId, input.tagId);
  if (!owned) return { ok: false, error: "You don’t own that product." };
  if (owned.tag.status === "revoked") return { ok: false, error: "The maker revoked this tag." };
  if ((owned.tag.status === "stolen") === input.stolen) return { ok: true };

  const wallet = await custodialWallet(input.userId);
  await setStolen(deps, wallet.signer, owned.tag.onchainAddress as Address, owned.manufacturerAddress as Address, input.stolen);
  await db.update(tags).set({ status: input.stolen ? "stolen" : "active" }).where(eq(tags.id, owned.tag.id));
  return { ok: true };
}
