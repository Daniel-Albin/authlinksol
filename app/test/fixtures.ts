import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/server/db";
import { organization, tags } from "@/server/db/schema";
import { createManufacturer, type ManufacturerRow } from "@/server/manufacturers";
import { createProduct, provisionTags, tagBaseUrl, virtualTag, type TagRow } from "@/server/tags";

/** A manufacturer (with its organization), one product and `count` provisioned tags. */
export async function seedManufacturer(count = 1) {
  const slug = `m-${randomUUID().slice(0, 8)}`;
  const [org] = await db.insert(organization).values({ id: randomUUID(), name: slug, slug, createdAt: new Date() }).returning();
  const m = await createManufacturer({ organizationId: org!.id, slug, name: `Maker ${slug}` });
  const product = await createProduct({ manufacturerId: m.id, name: "Runner 1", sku: "RUN-1" });
  const tagRows = await provisionTags(m, product.id, count, "SN");
  return { m, product, tags: tagRows };
}

/** Splits a tap URL into the handler's input. */
export function tapInput(url: string) {
  const u = new URL(url);
  return { slug: u.pathname.split("/").pop()!, e: u.searchParams.get("e"), c: u.searchParams.get("c") };
}

/** A virtual tag for a seeded tag; each `.tap()` gives the next genuine URL. */
export function tapper(m: ManufacturerRow, tag: TagRow) {
  const vt = virtualTag(m, tag);
  return () => tapInput(vt.tap(tagBaseUrl(m)));
}

export async function reloadTag(id: string) {
  const [row] = await db.select().from(tags).where(eq(tags.id, id));
  return row!;
}
