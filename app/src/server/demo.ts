import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "./db";
import { scans, tags } from "./db/schema";
import { findManufacturerBySlug } from "./manufacturers";
import { handleTap, type ScanResult, type TapInput } from "./scans";
import { virtualTag } from "./tags";

/** The demo brand behind "Try a demo tag". Its tags are virtual, so anyone can tap them. */
export const DEMO_SLUG = "highlast";

type Meta = Omit<TapInput, "slug" | "e" | "c">;

function inputFromUrl(slug: string, url: string, meta: Meta): TapInput {
  const q = new URL(url).searchParams;
  return { slug, e: q.get("e"), c: q.get("c"), ...meta };
}

/** Taps a random demo tag the way a phone would and runs the real check. Returns the scan id. */
export async function tapRandomDemoTag(meta: Meta): Promise<{ scanId: string; result: ScanResult } | null> {
  const m = await findManufacturerBySlug(DEMO_SLUG);
  if (!m) return null;
  const pool = await db
    .select()
    .from(tags)
    .where(and(eq(tags.manufacturerId, m.id), inArray(tags.status, ["provisioned", "active"])));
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
