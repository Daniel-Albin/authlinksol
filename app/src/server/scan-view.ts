import "server-only";
import { and, count, eq, min } from "drizzle-orm";
import { db } from "./db";
import { manufacturers, products, scans, tags } from "./db/schema";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Everything the scan result page shows. Selects only public columns: manufacturer keys must
 * never end up in a page payload.
 */
export async function getScanView(scanId: string) {
  if (!UUID.test(scanId)) return null;
  const [row] = await db
    .select({
      scan: { id: scans.id, result: scans.result, counter: scans.counter, createdAt: scans.createdAt },
      manufacturer: { name: manufacturers.name, slug: manufacturers.slug },
      tag: { id: tags.id, uid: tags.uid, serial: tags.serial, onchainAddress: tags.onchainAddress },
      product: { name: products.name, sku: products.sku, description: products.description, imageUrl: products.imageUrl },
    })
    .from(scans)
    .leftJoin(manufacturers, eq(scans.manufacturerId, manufacturers.id))
    .leftJoin(tags, eq(scans.tagId, tags.id))
    .leftJoin(products, eq(tags.productId, products.id))
    .where(eq(scans.id, scanId))
    .limit(1);
  if (!row) return null;

  const history = row.tag
    ? (
        await db
          .select({ verified: count(), firstVerifiedAt: min(scans.createdAt) })
          .from(scans)
          .where(and(eq(scans.tagId, row.tag.id), eq(scans.result, "genuine")))
      )[0]!
    : null;

  return { ...row, history };
}

export type ScanView = NonNullable<Awaited<ReturnType<typeof getScanView>>>;
