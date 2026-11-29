import "server-only";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "../db";
import { manufacturers, products, tags } from "../db/schema";
import { env } from "../env";
import { authoritySigner, type ManufacturerRow } from "../manufacturers";
import { ensureManufacturer, ensureTag, productMetadataHash, signerFromSecret, type ChainDeps } from "./chain";
import { rpcTransport } from "./transport";

let cached: Promise<ChainDeps | null> | undefined;

/** Whether this server has the keys to write to Solana. */
export function chainConfigured(): boolean {
  const e = env();
  return Boolean(e.AUTHLINK_ADMIN_KEY && e.AUTHLINK_VERIFIER_KEY);
}

/** The live cluster and AuthLink's keys, or null when the keys aren't configured (chain features off). */
export function chainDeps(): Promise<ChainDeps | null> {
  cached ??= (async () => {
    const e = env();
    if (!e.AUTHLINK_ADMIN_KEY || !e.AUTHLINK_VERIFIER_KEY) return null;
    return {
      transport: rpcTransport(e.SOLANA_RPC_URL),
      admin: await signerFromSecret(e.AUTHLINK_ADMIN_KEY),
      verifier: await signerFromSecret(e.AUTHLINK_VERIFIER_KEY),
    };
  })();
  return cached;
}

/** Creates the brand's manufacturer record on Solana (AuthLink pays) and marks the brand active. */
export async function publishBrand(brand: ManufacturerRow, deps: ChainDeps): Promise<ManufacturerRow> {
  if (brand.onchainAddress) return brand;
  const { address } = await ensureManufacturer(deps, brand.authorityAddress as Parameters<typeof ensureManufacturer>[1], brand.name);
  const [row] = await db
    .update(manufacturers)
    .set({ onchainAddress: address, status: "active" })
    .where(eq(manufacturers.id, brand.id))
    .returning();
  return row!;
}

/**
 * Registers every tag of the product that isn't on Solana yet (revoked tags stay off).
 * Returns how many were published. One transaction per tag, so a failure part-way keeps the rest.
 */
export async function publishProductTags(brand: ManufacturerRow, productId: string, deps: ChainDeps): Promise<number> {
  if (!brand.onchainAddress) throw new Error("publish the brand first");
  const [product] = await db
    .select()
    .from(products)
    .where(and(eq(products.id, productId), eq(products.manufacturerId, brand.id)));
  if (!product) throw new Error("product not found");

  const pending = await db
    .select()
    .from(tags)
    .where(and(eq(tags.productId, product.id), eq(tags.manufacturerId, brand.id), isNull(tags.onchainAddress), inArray(tags.status, ["provisioned", "stolen"])));
  if (!pending.length) return 0;

  const authority = await authoritySigner(brand);
  const hash = productMetadataHash(product);
  for (const tag of pending) {
    const { address, signature } = await ensureTag(deps, authority, Buffer.from(tag.uid, "hex"), hash);
    await db
      .update(tags)
      .set({
        onchainAddress: address,
        status: tag.status === "provisioned" ? "active" : tag.status,
        metadataHash: Buffer.from(hash).toString("hex"),
        registerSignature: signature,
        registeredAt: new Date(),
      })
      .where(eq(tags.id, tag.id));
  }
  return pending.length;
}
