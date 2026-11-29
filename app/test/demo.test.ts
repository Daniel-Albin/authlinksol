import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, expect, it } from "vitest";
import { db } from "@/server/db";
import { manufacturers, organization, scans } from "@/server/db/schema";
import { createManufacturer } from "@/server/manufacturers";
import { createProduct, provisionTags } from "@/server/tags";
import { DEMO_SLUG, replayDemoScan, tapRandomDemoTag } from "@/server/demo";

beforeAll(async () => {
  const [org] = await db.insert(organization).values({ id: randomUUID(), name: "Highlast", slug: DEMO_SLUG, createdAt: new Date() }).returning();
  const m = await createManufacturer({ organizationId: org!.id, slug: DEMO_SLUG, name: "Highlast" });
  await db.update(manufacturers).set({ status: "active" }).where(eq(manufacturers.id, m.id));
  const product = await createProduct({ manufacturerId: m.id, name: "Strata Runner" });
  await provisionTags(m, product.id, 3);
});

const result = async (id: string | null) => (await db.select().from(scans).where(eq(scans.id, id!)))[0]!.result;

it("a demo tap runs the real check and comes back genuine", async () => {
  expect(await result((await tapRandomDemoTag({}))!.scanId)).toBe("genuine");
});

it("replaying a genuine demo tap is caught as a copied link", async () => {
  const first = await tapRandomDemoTag({});
  expect(await result(await replayDemoScan(first!.scanId, {}))).toBe("replayed");
});

it("refuses to replay anything but a genuine demo scan", async () => {
  expect(await replayDemoScan("not-a-scan", {})).toBeNull();
  const copied = await replayDemoScan((await tapRandomDemoTag({}))!.scanId, {});
  expect(await replayDemoScan(copied!, {})).toBeNull();
});
