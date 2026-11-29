import "server-only";
import { createHash } from "node:crypto";
import { deriveTagKey, parseSunParams, SunError, verifySunMessage } from "@authlink/sdm";
import { and, eq, lt } from "drizzle-orm";
import { db } from "./db";
import { scanResult, scans, tags } from "./db/schema";
import { env } from "./env";
import { findManufacturerBySlug, sdmKeys } from "./manufacturers";
import { FILE_READ_KEY_NO, uidToHex } from "./tags";

export type ScanResult = (typeof scanResult.enumValues)[number];

export interface TapInput {
  slug: string;
  e: string | null;
  c: string | null;
  ip?: string | null;
  userAgent?: string | null;
  country?: string | null;
  city?: string | null;
}

/**
 * Checks one tap and records it. Returns the scan id for the result page.
 *
 * Order matters: the MAC is checked before anything is written, so forged data can't move a
 * tag's counter. The counter update is a single conditional UPDATE, so two requests racing
 * with the same URL can't both be accepted.
 */
export async function handleTap(input: TapInput): Promise<{ scanId: string; result: ScanResult }> {
  const meta = {
    ipHash: input.ip ? createHash("sha256").update(env().AUTHLINK_IP_SALT).update(input.ip).digest("hex").slice(0, 32) : null,
    userAgent: input.userAgent?.slice(0, 300) ?? null,
    country: input.country ?? null,
    city: input.city ?? null,
  };
  const record = async (row: { result: ScanResult; manufacturerId?: string; tagId?: string; counter?: number }) => {
    const [scan] = await db.insert(scans).values({ ...meta, ...row }).returning({ id: scans.id });
    return { scanId: scan!.id, result: row.result };
  };

  const m = await findManufacturerBySlug(input.slug);
  if (!m) return record({ result: "invalid" });

  let tap;
  try {
    const { metaReadKey, masterKey } = sdmKeys(m);
    tap = verifySunMessage({
      ...parseSunParams({ e: input.e, c: input.c }),
      metaReadKey,
      fileReadKey: (uid) => deriveTagKey(masterKey, uid, FILE_READ_KEY_NO),
    });
  } catch (err) {
    if (err instanceof SunError) return record({ result: "invalid", manufacturerId: m.id });
    throw err;
  }

  const [tag] = await db
    .select()
    .from(tags)
    .where(and(eq(tags.manufacturerId, m.id), eq(tags.uid, uidToHex(tap.uid))))
    .limit(1);
  if (!tag) return record({ result: "unknown_tag", manufacturerId: m.id, counter: tap.counter });

  const accepted = await db
    .update(tags)
    .set({ lastCounter: tap.counter })
    .where(and(eq(tags.id, tag.id), lt(tags.lastCounter, tap.counter)))
    .returning({ id: tags.id });

  const result: ScanResult =
    accepted.length === 0 ? "replayed" : tag.status === "revoked" ? "revoked" : tag.status === "stolen" ? "stolen" : "genuine";
  return record({ result, manufacturerId: m.id, tagId: tag.id, counter: tap.counter });
}
