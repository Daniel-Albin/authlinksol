import { randomUUID } from "node:crypto";
import { deployAuthlink } from "@authlink/client/testing";
import { generateKeyPairSigner, lamports } from "@solana/kit";
import { and, eq, isNull } from "drizzle-orm";
import { LiteSVM } from "litesvm";
import { beforeAll, expect, it } from "vitest";
import { createBrandForUser } from "@/server/brands";
import { db } from "@/server/db";
import { manufacturers, tags, user } from "@/server/db/schema";
import { tapRandomDemoTag, topUpDemoTags } from "@/server/demo";
import { ensureConfig, type ChainDeps } from "@/server/solana/chain";
import { createProduct, provisionTags } from "@/server/tags";
import { liteSvmTransport } from "./litesvm-transport";

let deps: ChainDeps;

beforeAll(async () => {
  const svm = new LiteSVM();
  const admin = await generateKeyPairSigner();
  svm.airdrop(admin.address, lamports(100_000_000_000n));
  await deployAuthlink(svm, admin.address);
  deps = { transport: liteSvmTransport(svm), admin, verifier: await generateKeyPairSigner() };
  await ensureConfig(deps);
});

/** A demo-like brand, not yet on Solana: Strata Runner with STR-0001..2, Fieldline Boot with FLD-0001. */
async function demoBrand() {
  const uid = randomUUID();
  await db.insert(user).values({ id: uid, name: "D", email: `${uid}@test.example`, emailVerified: false, createdAt: new Date(), updatedAt: new Date() });
  const slug = `demo-${uid.slice(0, 8)}`;
  const brand = await createBrandForUser(uid, { name: "Demo Test", slug });
  const runner = await createProduct({ manufacturerId: brand.id, name: "Strata Runner", sku: "STR-01" });
  const boot = await createProduct({ manufacturerId: brand.id, name: "Fieldline Boot", sku: "FLD-07" });
  await provisionTags(brand, runner.id, 2, "STR");
  await provisionTags(brand, boot.id, 1, "FLD");
  return { brand, slug };
}

const brandTags = (brandId: string) => db.select().from(tags).where(eq(tags.manufacturerId, brandId)).orderBy(tags.serial);
const claim = (id: string) => db.update(tags).set({ ownerAddress: `owner-${id.slice(0, 8)}` }).where(eq(tags.id, id));

it("refills claimed demo tags with new ones, publishing the brand and every tag on Solana", async () => {
  const { brand, slug } = await demoBrand();
  const [first, second] = await brandTags(brand.id);
  await claim(first!.id);
  await claim(second!.id);

  expect(await topUpDemoTags(deps, { slug, target: 3 })).toBe(2);

  const [m] = await db.select().from(manufacturers).where(eq(manufacturers.id, brand.id));
  expect(m!.onchainAddress).not.toBeNull();
  const rows = await brandTags(brand.id);
  // Serials continue per product, starting with the first product by name.
  expect(rows.map((t) => t.serial)).toEqual(["FLD-0001", "FLD-0002", "STR-0001", "STR-0002", "STR-0003"]);
  expect(rows.every((t) => t.onchainAddress && t.status === "active")).toBe(true);
  // The claimed tags stay with their owners.
  expect(rows.filter((t) => t.ownerAddress)).toHaveLength(2);
  // Full again, so a second refill makes nothing.
  expect(await topUpDemoTags(deps, { slug, target: 3 })).toBe(0);
});

it("runs one refill at a time", async () => {
  const { brand, slug } = await demoBrand();
  const [first] = await brandTags(brand.id);
  await claim(first!.id);
  const made = await Promise.all([topUpDemoTags(deps, { slug, target: 3 }), topUpDemoTags(deps, { slug, target: 3 })]);
  expect(made.sort()).toEqual([0, 1]);
  const unclaimed = await db.select().from(tags).where(and(eq(tags.manufacturerId, brand.id), isNull(tags.ownerAddress)));
  expect(unclaimed).toHaveLength(3);
});

it("taps an unclaimed demo tag when there is one", async () => {
  const { brand, slug } = await demoBrand();
  const [a, b, c] = await brandTags(brand.id);
  await claim(a!.id);
  await claim(b!.id);
  for (let i = 0; i < 8; i++) expect((await tapRandomDemoTag({}, slug))?.result).toBe("genuine");
  // All eight taps landed on the one unclaimed tag.
  const counters = Object.fromEntries((await brandTags(brand.id)).map((t) => [t.id, t.lastCounter]));
  expect(counters).toEqual({ [a!.id]: 0, [b!.id]: 0, [c!.id]: 8 });
});
