import "server-only";
import { deriveTagKey, randomUid, VirtualTag } from "@authlink/sdm";
import { products, tags } from "./db/schema";
import { db } from "./db";
import { env } from "./env";
import { sdmKeys, type ManufacturerRow } from "./manufacturers";

export type TagRow = typeof tags.$inferSelect;
export type ProductRow = typeof products.$inferSelect;

/** Key slot 2 on the tag holds its own MAC key, derived from the manufacturer's master key. */
export const FILE_READ_KEY_NO = 2;

export const uidToHex = (uid: Uint8Array) => Buffer.from(uid).toString("hex").toUpperCase();

/** The URL programmed into every one of a manufacturer's tags. The tag appends `?e=…&c=…`. */
export function tagBaseUrl(m: Pick<ManufacturerRow, "slug">): string {
  return new URL(`/t/${m.slug}`, env().APP_URL).toString();
}

export async function createProduct(input: {
  manufacturerId: string;
  name: string;
  sku?: string;
  description?: string;
  imageUrl?: string;
  attributes?: Record<string, string>;
}): Promise<ProductRow> {
  const [row] = await db.insert(products).values(input).returning();
  return row!;
}

/** Records new tags for a product. With real hardware this is where the tag writer would program them. */
export async function provisionTags(
  m: ManufacturerRow,
  productId: string,
  count: number,
  serialPrefix?: string,
  startAt = 1,
): Promise<TagRow[]> {
  if (!Number.isInteger(count) || count < 1 || count > 500) throw new Error("count must be 1-500");
  const rows = Array.from({ length: count }, (_, i) => ({
    uid: uidToHex(randomUid()),
    manufacturerId: m.id,
    productId,
    serial: serialPrefix ? `${serialPrefix}-${String(startAt + i).padStart(4, "0")}` : null,
  }));
  return db.insert(tags).values(rows).returning();
}

/**
 * A software stand-in for the physical tag, picking up where its counter left off, so
 * `virtualTag(...).tap(tagBaseUrl(m))` produces exactly the URL the real tag would.
 */
export function virtualTag(m: ManufacturerRow, tag: Pick<TagRow, "uid" | "lastCounter">): VirtualTag {
  const { metaReadKey, masterKey } = sdmKeys(m);
  const uid = Buffer.from(tag.uid, "hex");
  return new VirtualTag(uid, { metaReadKey, fileReadKey: deriveTagKey(masterKey, uid, FILE_READ_KEY_NO) }, tag.lastCounter);
}
