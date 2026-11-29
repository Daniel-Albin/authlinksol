import "server-only";
import type { Address } from "@solana/kit";
import { and, eq } from "drizzle-orm";
import { db } from "./db";
import { tags } from "./db/schema";
import { authoritySigner, type ManufacturerRow } from "./manufacturers";
import { revokeTag, setStolen, type ChainDeps } from "./solana/chain";
import type { TagRow } from "./tags";

type Result = { ok: true } | { ok: false; error: string };

/**
 * The brand's own tag actions. A published tag changes on Solana first, signed by the brand's
 * authority; an unpublished one only changes here. Once a shopper owns it, theft is theirs to report.
 */
export async function brandSetStolen(brand: ManufacturerRow, tag: TagRow, stolen: boolean, deps: ChainDeps | null): Promise<Result> {
  if (tag.status === "revoked") return { ok: false, error: "This tag is revoked." };
  if (tag.ownerAddress) return { ok: false, error: "A shopper owns this product now, so they report it stolen." };
  if ((tag.status === "stolen") === stolen) return { ok: true };
  if (tag.onchainAddress) {
    if (!deps || !brand.onchainAddress) return { ok: false, error: "Publishing to Solana isn’t set up on this server." };
    await setStolen(deps, await authoritySigner(brand), tag.onchainAddress as Address, brand.onchainAddress as Address, stolen);
  }
  const restored = tag.onchainAddress ? "active" : "provisioned";
  await db.update(tags).set({ status: stolen ? "stolen" : restored }).where(and(eq(tags.id, tag.id), eq(tags.manufacturerId, brand.id)));
  return { ok: true };
}

export async function brandRevoke(brand: ManufacturerRow, tag: TagRow, deps: ChainDeps | null): Promise<Result> {
  if (tag.status === "revoked") return { ok: true };
  if (tag.onchainAddress) {
    if (!deps || !brand.onchainAddress) return { ok: false, error: "Publishing to Solana isn’t set up on this server." };
    await revokeTag(deps, await authoritySigner(brand), brand.onchainAddress as Address, tag.onchainAddress as Address);
  }
  await db.update(tags).set({ status: "revoked" }).where(and(eq(tags.id, tag.id), eq(tags.manufacturerId, brand.id)));
  return { ok: true };
}
