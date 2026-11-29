import { randomUUID } from "node:crypto";
import { getManufacturerDecoder, getTagDecoder, TagStatus } from "@authlink/client";
import { deployAuthlink } from "@authlink/client/testing";
import { generateKeyPairSigner, isNone, isSome, lamports } from "@solana/kit";
import { eq } from "drizzle-orm";
import { LiteSVM } from "litesvm";
import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { tags, user } from "@/server/db/schema";
import { createBrandForUser } from "@/server/brands";
import { ensureConfig, productMetadataHash, type ChainDeps } from "@/server/solana/chain";
import { publishBrand, publishProductTags } from "@/server/solana";
import { claimProduct } from "@/server/claims";
import { handleTap } from "@/server/scans";
import { createProduct, provisionTags, tagBaseUrl, virtualTag } from "@/server/tags";
import { walletAddressOf } from "@/server/wallets";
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

describe("claiming a product with a fresh tap", () => {
  async function publishedTagWithGenuineTap() {
    const { brand, product, rows } = await brandWithTags(1);
    const published = await publishBrand(brand, deps);
    await publishProductTags(published, product.id, deps);
    const [tag] = await db.select().from(tags).where(eq(tags.id, rows[0]!.id));
    const url = new URL(virtualTag(published, tag!).tap(tagBaseUrl(published)));
    const { scanId, result } = await handleTap({ slug: published.slug, e: url.searchParams.get("e"), c: url.searchParams.get("c") });
    expect(result).toBe("genuine");
    return { tag: tag!, scanId };
  }
  const newShopper = async () => {
    const id = randomUUID();
    await db.insert(user).values({ id, name: "Shopper", email: `${id}@test.example`, emailVerified: false, createdAt: new Date(), updatedAt: new Date() });
    return id;
  };

  it("makes the shopper the owner on Solana and here", async () => {
    const { tag, scanId } = await publishedTagWithGenuineTap();
    const shopper = await newShopper();
    const res = await claimProduct({ userId: shopper, scanId, tokenScanId: scanId }, deps);
    expect(res.ok).toBe(true);
    const owner = res.ok ? res.owner : null;
    expect(owner).toBe(await walletAddressOf(shopper));
    const onchain = getTagDecoder().decode((await deps.transport.accountData(tag.onchainAddress as never))!);
    expect(isSome(onchain.owner) && onchain.owner.value).toBe(owner);
    expect((await db.select().from(tags).where(eq(tags.id, tag.id)))[0]!.ownerAddress).toBe(owner);
  });

  it("refuses a second claim and a claim from another browser", async () => {
    const { scanId } = await publishedTagWithGenuineTap();
    expect(await claimProduct({ userId: await newShopper(), scanId, tokenScanId: "someone-else" }, deps)).toMatchObject({ ok: false });
    expect((await claimProduct({ userId: await newShopper(), scanId, tokenScanId: scanId }, deps)).ok).toBe(true);
    const again = await claimProduct({ userId: await newShopper(), scanId, tokenScanId: scanId }, deps);
    expect(again).toEqual({ ok: false, error: "This product already has an owner." });
  });
});
