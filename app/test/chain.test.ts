import { randomUUID } from "node:crypto";
import { getManufacturerDecoder, getTagDecoder, TagStatus } from "@authlink/client";
import { deployAuthlink } from "@authlink/client/testing";
import { generateKeyPairSigner, isNone, lamports } from "@solana/kit";
import { eq } from "drizzle-orm";
import { LiteSVM } from "litesvm";
import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { tags, user } from "@/server/db/schema";
import { createBrandForUser } from "@/server/brands";
import { ensureConfig, productMetadataHash, type ChainDeps } from "@/server/solana/chain";
import { publishBrand, publishProductTags } from "@/server/solana";
import { createProduct, provisionTags } from "@/server/tags";
import { liteSvmTransport } from "./litesvm-transport";

let deps: ChainDeps;
let svm: LiteSVM;

beforeAll(async () => {
  svm = new LiteSVM();
  const admin = await generateKeyPairSigner();
  svm.airdrop(admin.address, lamports(100_000_000_000n));
  await deployAuthlink(svm, admin.address);
  deps = { transport: liteSvmTransport(svm), admin, verifier: await generateKeyPairSigner() };
  await ensureConfig(deps);
});

async function brandWithTags(n: number) {
  const uid = randomUUID();
  await db.insert(user).values({ id: uid, name: "T", email: `${uid}@test.example`, emailVerified: false, createdAt: new Date(), updatedAt: new Date() });
  const brand = await createBrandForUser(uid, { name: "Chain Test", slug: `c-${uid.slice(0, 8)}` });
  const product = await createProduct({ manufacturerId: brand.id, name: "Field Watch", sku: "FW-1" });
  const rows = await provisionTags(brand, product.id, n, "FW");
  return { brand, product, rows };
}

describe("publishing to Solana", () => {
  it("publishes a brand as an active manufacturer", async () => {
    const { brand } = await brandWithTags(0 + 1);
    const published = await publishBrand(brand, deps);
    expect(published.status).toBe("active");
    const onchain = getManufacturerDecoder().decode((await deps.transport.accountData(published.onchainAddress as never))!);
    expect(onchain).toMatchObject({ authority: brand.authorityAddress, name: "Chain Test", active: true });
    expect((await publishBrand(published, deps)).onchainAddress).toBe(published.onchainAddress);
  });

  it("registers a product's tags with the product's hash and records them", async () => {
    const { brand, product, rows } = await brandWithTags(3);
    const published = await publishBrand(brand, deps);
    expect(await publishProductTags(published, product.id, deps)).toBe(3);
    expect(await publishProductTags(published, product.id, deps)).toBe(0);

    const [row] = await db.select().from(tags).where(eq(tags.id, rows[0]!.id));
    expect(row).toMatchObject({ status: "active" });
    const onchain = getTagDecoder().decode((await deps.transport.accountData(row!.onchainAddress as never))!);
    expect(Buffer.from(onchain.uid).toString("hex").toUpperCase()).toBe(row!.uid);
    expect(onchain.status).toBe(TagStatus.Active);
    expect(isNone(onchain.owner)).toBe(true);
    expect(Buffer.from(onchain.metadataHash).equals(Buffer.from(productMetadataHash(product)))).toBe(true);
  });

  it("won't publish tags before the brand", async () => {
    const { brand, product } = await brandWithTags(1);
    await expect(publishProductTags(brand, product.id, deps)).rejects.toThrow(/brand first/);
  });
});
