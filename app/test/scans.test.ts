import { randomBytes } from "node:crypto";
import { deriveTagKey, randomUid, VirtualTag } from "@authlink/sdm";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { scans, tags } from "@/server/db/schema";
import { sdmKeys } from "@/server/manufacturers";
import { handleTap } from "@/server/scans";
import { tagBaseUrl } from "@/server/tags";
import { reloadTag, seedManufacturer, tapInput, tapper } from "./fixtures";

const scanRow = async (id: string) => (await db.select().from(scans).where(eq(scans.id, id)))[0]!;

describe("handleTap", () => {
  it("accepts a genuine tap and remembers its counter", async () => {
    const { m, tags: [tag] } = await seedManufacturer();
    const res = await handleTap(tapper(m, tag!)());
    expect(res.result).toBe("genuine");
    expect((await reloadTag(tag!.id)).lastCounter).toBe(1);
    expect(await scanRow(res.scanId)).toMatchObject({ result: "genuine", tagId: tag!.id, manufacturerId: m.id, counter: 1 });
  });

  it("flags the same URL used twice as replayed", async () => {
    const { m, tags: [tag] } = await seedManufacturer();
    const url = tapper(m, tag!)();
    expect((await handleTap(url)).result).toBe("genuine");
    expect((await handleTap(url)).result).toBe("replayed");
  });

  it("flags an older URL as replayed once a newer tap was seen", async () => {
    const { m, tags: [tag] } = await seedManufacturer();
    const tap = tapper(m, tag!);
    const old = tap();
    await handleTap(tap());
    expect((await handleTap(old)).result).toBe("replayed");
  });

  it("rejects an edited MAC without touching the counter", async () => {
    const { m, tags: [tag] } = await seedManufacturer();
    const input = tapper(m, tag!)();
    const c = input.c!;
    const res = await handleTap({ ...input, c: (c[0] === "0" ? "1" : "0") + c.slice(1) });
    expect(res.result).toBe("invalid");
    expect((await reloadTag(tag!.id)).lastCounter).toBe(0);
  });

  it("rejects a tap sent to another manufacturer's URL", async () => {
    const a = await seedManufacturer();
    const b = await seedManufacturer();
    const input = tapper(a.m, a.tags[0]!)();
    expect((await handleTap({ ...input, slug: b.m.slug })).result).toBe("invalid");
  });

  it("rejects an unknown manufacturer and garbage input", async () => {
    expect((await handleTap({ slug: "nobody", e: "00".repeat(16), c: "00".repeat(8) })).result).toBe("invalid");
    const { m } = await seedManufacturer();
    expect((await handleTap({ slug: m.slug, e: "xyz", c: null })).result).toBe("invalid");
  });

  it("reports a correctly signed tag that was never provisioned as unknown", async () => {
    const { m } = await seedManufacturer();
    const { metaReadKey, masterKey } = sdmKeys(m);
    const uid = randomUid();
    const stray = new VirtualTag(uid, { metaReadKey, fileReadKey: deriveTagKey(masterKey, uid, 2) });
    expect((await handleTap(tapInput(stray.tap(tagBaseUrl(m))))).result).toBe("unknown_tag");
  });

  it.each(["revoked", "stolen"] as const)("reports a %s tag", async (status) => {
    const { m, tags: [tag] } = await seedManufacturer();
    await db.update(tags).set({ status }).where(eq(tags.id, tag!.id));
    expect((await handleTap(tapper(m, tag!)())).result).toBe(status);
  });

  it("accepts a URL only once even when requests race", async () => {
    const { m, tags: [tag] } = await seedManufacturer();
    const url = tapper(m, tag!)();
    const results = await Promise.all(Array.from({ length: 8 }, () => handleTap(url)));
    expect(results.filter((r) => r.result === "genuine")).toHaveLength(1);
    expect(results.filter((r) => r.result === "replayed")).toHaveLength(7);
  });

  it("stores a salted hash of the IP, never the IP itself", async () => {
    const { m, tags: [tag] } = await seedManufacturer();
    const ip = `203.0.113.${randomBytes(1)[0]}`;
    const res = await handleTap({ ...tapper(m, tag!)(), ip });
    const row = await scanRow(res.scanId);
    expect(row.ipHash).toMatch(/^[0-9a-f]{32}$/);
    expect(JSON.stringify(row)).not.toContain(ip);
  });
});
