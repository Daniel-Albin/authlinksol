import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { user } from "@/server/db/schema";
import { BrandError, createBrandForUser, getBrandForUser, slugFromName } from "@/server/brands";
import { getOverview, getProduct, getTag, listProducts, listTags, needsAttention } from "@/server/dashboard";
import { handleTap } from "@/server/scans";
import { createProduct, provisionTags } from "@/server/tags";
import { tapInput } from "./fixtures";
import { virtualTag, tagBaseUrl } from "@/server/tags";

async function newUser() {
  const id = randomUUID();
  await db.insert(user).values({ id, name: "Test", email: `${id}@test.example`, emailVerified: false, createdAt: new Date(), updatedAt: new Date() });
  return id;
}

const fieldOf = async (p: Promise<unknown>) => p.then(() => null, (e) => (e instanceof BrandError ? e.field : String(e)));

describe("brands", () => {
  it("sets up a brand the user then works in", async () => {
    const uid = await newUser();
    const slug = `b-${randomUUID().slice(0, 8)}`;
    const brand = await createBrandForUser(uid, { name: "Northwind Goods", slug });
    expect(brand).toMatchObject({ slug, name: "Northwind Goods", status: "pending" });
    expect((await getBrandForUser(uid))?.id).toBe(brand.id);
  });

  it("rejects a taken address, a bad address and a second brand", async () => {
    const a = await newUser();
    const slug = `b-${randomUUID().slice(0, 8)}`;
    await createBrandForUser(a, { name: "First", slug });
    expect(await fieldOf(createBrandForUser(await newUser(), { name: "Copycat", slug }))).toBe("slug");
    expect(await fieldOf(createBrandForUser(await newUser(), { name: "Bad", slug: "Has Spaces" }))).toBe("slug");
    expect(await fieldOf(createBrandForUser(a, { name: "Second", slug: `b-${randomUUID().slice(0, 8)}` }))).toBe("name");
  });

  it("makes a starting address from the name", () => {
    expect(slugFromName("  Crème Brûlée & Co.  ")).toBe("creme-brulee-co");
  });
});

describe("dashboard reads are scoped to the brand", () => {
  async function brandWithTag() {
    const brand = await createBrandForUser(await newUser(), { name: "Scoped", slug: `s-${randomUUID().slice(0, 8)}` });
    const product = await createProduct({ manufacturerId: brand.id, name: "Trail Shell" });
    const [tag] = await provisionTags(brand, product.id, 1, "TS");
    return { brand, product, tag: tag! };
  }

  it("never returns another brand's product or tag", async () => {
    const a = await brandWithTag();
    const b = await brandWithTag();
    expect(await getProduct(b.brand.id, a.product.id)).toBeNull();
    expect(await getTag(b.brand.id, a.tag.id)).toBeNull();
    expect((await listTags(b.brand.id)).map((t) => t.id)).not.toContain(a.tag.id);
    expect((await listProducts(b.brand.id)).map((p) => p.id)).not.toContain(a.product.id);
  });

  it("counts genuine taps and copied links", async () => {
    const { brand, tag } = await brandWithTag();
    const vt = virtualTag(brand, tag);
    const first = tapInput(vt.tap(tagBaseUrl(brand)));
    await handleTap(first);
    await handleTap(tapInput(vt.tap(tagBaseUrl(brand))));
    await handleTap(first); // the copied link
    const o = await getOverview(brand.id);
    expect(o.week).toEqual({ genuine: 2, copied: 1, failed: 0 });
    expect(o.recent).toHaveLength(3);
    const [listed] = await listTags(brand.id);
    expect(listed).toMatchObject({ id: tag.id, genuine: 2 });
    expect((await getTag(brand.id, tag.id))?.scans).toHaveLength(3);
  });
});

describe("needs attention", () => {
  it("groups the week's copied links by tag, with where they came from", async () => {
    const brand = await createBrandForUser(await newUser(), { name: "Watch", slug: `w-${randomUUID().slice(0, 8)}` });
    const product = await createProduct({ manufacturerId: brand.id, name: "Dial" });
    const [tag] = await provisionTags(brand, product.id, 1, "DL");
    const vt = virtualTag(brand, tag!);
    const first = tapInput(vt.tap(tagBaseUrl(brand)));
    await handleTap({ ...first, country: "GB" });
    await handleTap({ ...first, country: "NG" });
    await handleTap({ ...first, country: "GH" });
    const rows = await needsAttention(brand.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ tagId: tag!.id, result: "replayed", taps: 2 });
    expect([...rows[0]!.countries].sort()).toEqual(["GH", "NG"]);
  });
});
