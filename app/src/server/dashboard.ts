import "server-only";
import { and, count, desc, eq, gte, inArray, max, sql } from "drizzle-orm";
import { db } from "./db";
import { products, scans, tags } from "./db/schema";

/**
 * Read models for the brand dashboard. Every function takes the brand's id from the signed-in
 * user's session and filters on it, so one brand can never read another's rows.
 */

const genuineTaps = sql<number>`count(*) filter (where ${scans.result} = 'genuine')`.mapWith(Number);

export async function getOverview(manufacturerId: string) {
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [week] = await db
    .select({
      genuine: genuineTaps,
      copied: sql<number>`count(*) filter (where ${scans.result} = 'replayed')`.mapWith(Number),
      failed: sql<number>`count(*) filter (where ${scans.result} in ('invalid', 'unknown_tag'))`.mapWith(Number),
    })
    .from(scans)
    .where(and(eq(scans.manufacturerId, manufacturerId), gte(scans.createdAt, since)));
  const [totals] = await db.select({ tags: count() }).from(tags).where(eq(tags.manufacturerId, manufacturerId));
  const [productTotal] = await db.select({ products: count() }).from(products).where(eq(products.manufacturerId, manufacturerId));
  return { week: week!, tags: totals!.tags, products: productTotal!.products, recent: await recentScans(manufacturerId, 12) };
}

export async function recentScans(manufacturerId: string, limit: number, tagId?: string) {
  return db
    .select({
      id: scans.id,
      result: scans.result,
      counter: scans.counter,
      createdAt: scans.createdAt,
      city: scans.city,
      country: scans.country,
      tagId: tags.id,
      serial: tags.serial,
      uid: tags.uid,
      product: products.name,
    })
    .from(scans)
    .leftJoin(tags, eq(scans.tagId, tags.id))
    .leftJoin(products, eq(tags.productId, products.id))
    .where(and(eq(scans.manufacturerId, manufacturerId), tagId ? eq(scans.tagId, tagId) : undefined))
    .orderBy(desc(scans.createdAt))
    .limit(limit);
}

export async function listProducts(manufacturerId: string) {
  return db
    .select({ id: products.id, name: products.name, sku: products.sku, imageUrl: products.imageUrl, createdAt: products.createdAt, tags: count(tags.id) })
    .from(products)
    .leftJoin(tags, eq(tags.productId, products.id))
    .where(eq(products.manufacturerId, manufacturerId))
    .groupBy(products.id)
    .orderBy(desc(products.createdAt));
}

export async function getProduct(manufacturerId: string, productId: string) {
  if (!isUuid(productId)) return null;
  const [row] = await db
    .select()
    .from(products)
    .where(and(eq(products.id, productId), eq(products.manufacturerId, manufacturerId)))
    .limit(1);
  return row ?? null;
}

export async function listTags(manufacturerId: string, productId?: string) {
  const stats = db
    .select({ tagId: scans.tagId, genuine: genuineTaps.as("genuine"), lastTap: max(scans.createdAt).as("last_tap") })
    .from(scans)
    .where(eq(scans.manufacturerId, manufacturerId))
    .groupBy(scans.tagId)
    .as("stats");
  return db
    .select({
      id: tags.id,
      serial: tags.serial,
      uid: tags.uid,
      status: tags.status,
      product: products.name,
      productId: products.id,
      genuine: sql<number>`coalesce(${stats.genuine}, 0)`.mapWith(Number),
      lastTap: stats.lastTap,
    })
    .from(tags)
    .innerJoin(products, eq(tags.productId, products.id))
    .leftJoin(stats, eq(stats.tagId, tags.id))
    .where(and(eq(tags.manufacturerId, manufacturerId), productId ? eq(tags.productId, productId) : undefined))
    .orderBy(tags.serial, tags.createdAt);
}

export async function getTag(manufacturerId: string, tagId: string) {
  if (!isUuid(tagId)) return null;
  const [row] = await db
    .select({ tag: tags, product: { id: products.id, name: products.name, sku: products.sku } })
    .from(tags)
    .innerJoin(products, eq(tags.productId, products.id))
    .where(and(eq(tags.id, tagId), eq(tags.manufacturerId, manufacturerId)))
    .limit(1);
  if (!row) return null;
  return { ...row, scans: await recentScans(manufacturerId, 50, tagId) };
}

/** Tags a brand can still test-tap or report (not revoked). */
export async function ownedLiveTag(manufacturerId: string, tagId: string) {
  if (!isUuid(tagId)) return null;
  const [row] = await db
    .select()
    .from(tags)
    .where(and(eq(tags.id, tagId), eq(tags.manufacturerId, manufacturerId), inArray(tags.status, ["provisioned", "active", "stolen"])))
    .limit(1);
  return row ?? null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (s: string) => UUID.test(s);

/**
 * The last week's taps a brand should look at, grouped by tag: copied links, failed checks and
 * taps on stolen or revoked tags. Genuine taps never appear here.
 */
export async function needsAttention(manufacturerId: string) {
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  return db
    .select({
      tagId: scans.tagId,
      serial: tags.serial,
      uid: tags.uid,
      product: products.name,
      result: scans.result,
      taps: count(),
      latest: max(scans.createdAt),
      countries: sql<string[]>`array_remove(array_agg(distinct ${scans.country}), null)`,
    })
    .from(scans)
    .leftJoin(tags, eq(scans.tagId, tags.id))
    .leftJoin(products, eq(tags.productId, products.id))
    .where(and(eq(scans.manufacturerId, manufacturerId), gte(scans.createdAt, since), inArray(scans.result, ["replayed", "invalid", "stolen", "revoked", "unknown_tag"])))
    .groupBy(scans.tagId, tags.serial, tags.uid, products.name, scans.result)
    .orderBy(desc(max(scans.createdAt)))
    .limit(20);
}
