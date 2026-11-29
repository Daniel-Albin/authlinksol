import "server-only";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "./db";
import { products, scans, tags } from "./db/schema";
import { findManufacturerBySlug } from "./manufacturers";
import { handleTap, type ScanResult, type TapInput } from "./scans";
import { publishBrand, publishProductTags } from "./solana";
import type { ChainDeps } from "./solana/chain";
import { provisionTags, virtualTag } from "./tags";

/** The demo brand behind "Try a demo tag". Its tags are virtual, so anyone can tap them. */
export const DEMO_SLUG = "highlast";

type Meta = Omit<TapInput, "slug" | "e" | "c">;

function inputFromUrl(slug: string, url: string, meta: Meta): TapInput {
  const q = new URL(url).searchParams;
  return { slug, e: q.get("e"), c: q.get("c"), ...meta };
}

/**
 * Taps a random demo tag the way a phone would and runs the real check. Returns the scan id.
 * It picks a tag nobody has claimed yet when there is one, so every visitor can try claiming.
 */
export async function tapRandomDemoTag(meta: Meta, slug = DEMO_SLUG): Promise<{ scanId: string; result: ScanResult } | null> {
  const m = await findManufacturerBySlug(slug);
  if (!m) return null;
  const live = await db
    .select()
    .from(tags)
    .where(and(eq(tags.manufacturerId, m.id), inArray(tags.status, ["provisioned", "active"])));
  const unclaimed = live.filter((t) => !t.ownerAddress);
  const pool = unclaimed.length ? unclaimed : live;
  const tag = pool[Math.floor(Math.random() * pool.length)];
  if (!tag) return null;
  const url = virtualTag(m, tag).tap(`https://authlink.invalid/t/${m.slug}`);
  return handleTap(inputFromUrl(m.slug, url, meta));
}

/**
 * Re-sends the exact tap behind a genuine demo scan, as someone holding a copy of that link would.
 * The real check then flags it as copied. Returns the new scan id.
 */
export async function replayDemoScan(scanId: string, meta: Meta): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/i.test(scanId)) return null;
  const m = await findManufacturerBySlug(DEMO_SLUG);
  if (!m) return null;
  const [row] = await db
    .select({ counter: scans.counter, result: scans.result, uid: tags.uid })
    .from(scans)
    .innerJoin(tags, eq(scans.tagId, tags.id))
    .where(and(eq(scans.id, scanId), eq(scans.manufacturerId, m.id)))
    .limit(1);
  if (!row || row.result !== "genuine" || !row.counter) return null;
  // Starting one below the used counter, the virtual tag's next tap reproduces that exact counter.
  const url = virtualTag(m, { uid: row.uid, lastCounter: row.counter - 1 }).tap(`https://authlink.invalid/t/${m.slug}`);
  return (await handleTap(inputFromUrl(m.slug, url, meta))).scanId;
}

/** How many unclaimed demo tags to keep ready. */
export const DEMO_POOL = 3;

/**
 * Keeps "Try a demo tag" claimable. A claim on Solana can't be taken back (that's the point of the
 * public record), so a claimed demo tag stays with whoever claimed it. Instead, when fewer than `target`
 * unclaimed tags are left, this makes new ones for the demo products, continuing their serials, and
 * publishes them, publishing the brand first if it isn't on Solana yet. One refill runs at a time (a
 * Postgres advisory lock); a second caller returns at once. Returns how many tags it made.
 */
export async function topUpDemoTags(deps: ChainDeps, { slug = DEMO_SLUG, target = DEMO_POOL } = {}): Promise<number> {
  const found = await findManufacturerBySlug(slug);
  if (!found) return 0;
  return db.transaction(async (tx) => {
    const lock = await tx.execute<{ locked: boolean }>(sql`select pg_try_advisory_xact_lock(hashtext(${`authlink:demo-top-up:${slug}`})) as locked`);
    if (!lock.rows[0]?.locked) return 0;

    const brand = await publishBrand(found, deps);
    const [{ n }] = (await db
      .select({ n: sql<number>`count(*)::int` })
      .from(tags)
      .where(and(eq(tags.manufacturerId, brand.id), inArray(tags.status, ["provisioned", "active"]), isNull(tags.ownerAddress)))) as [{ n: number }];
    const missing = Math.max(0, target - n);

    const demoProducts = await db.select().from(products).where(eq(products.manufacturerId, brand.id)).orderBy(asc(products.name));
    for (let i = 0; i < missing && demoProducts.length; i++) {
      const product = demoProducts[i % demoProducts.length]!;
      const { prefix, next } = await nextSerial(product.id);
      await provisionTags(brand, product.id, 1, prefix, next);
    }
    // Publishes the new tags, and any an earlier refill made but didn't get onto Solana.
    for (const product of demoProducts) await publishProductTags(brand, product.id, deps);
    return demoProducts.length ? missing : 0;
  });
}

/** The prefix a product's serials use (STR in STR-0005) and the number after its highest. */
async function nextSerial(productId: string): Promise<{ prefix: string | undefined; next: number }> {
  const rows = await db.select({ serial: tags.serial }).from(tags).where(eq(tags.productId, productId));
  let prefix: string | undefined;
  let max = 0;
  for (const { serial } of rows) {
    const m = serial?.match(/^(.*)-(\d+)$/);
    if (!m) continue;
    prefix ??= m[1];
    max = Math.max(max, Number(m[2]));
  }
  return { prefix, next: Math.max(max, rows.length) + 1 };
}
