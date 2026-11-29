import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { user } from "@/server/db/schema";
import { createBrandForUser } from "@/server/brands";
import { getProduct } from "@/server/dashboard";
import { ImageError, readProductImage, removeProductImage, saveProductImage } from "@/server/images";
import { createProduct } from "@/server/tags";

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);

async function brandProduct() {
  const id = randomUUID();
  await db.insert(user).values({ id, name: "T", email: `${id}@test.example`, emailVerified: false, createdAt: new Date(), updatedAt: new Date() });
  const brand = await createBrandForUser(id, { name: "Photo Co", slug: `p-${id.slice(0, 8)}` });
  return { brand, product: await createProduct({ manufacturerId: brand.id, name: "Lamp" }) };
}

describe("product photos", () => {
  it("stores a photo, gives the product a versioned URL, and removes it", async () => {
    const { brand, product } = await brandProduct();
    await saveProductImage(brand.id, product.id, { type: "image/png", bytes: PNG });
    expect((await readProductImage(product.id))?.bytes.equals(PNG)).toBe(true);
    expect((await getProduct(brand.id, product.id))?.imageUrl).toMatch(new RegExp(`^/images/${product.id}\\?v=\\d+$`));
    await removeProductImage(brand.id, product.id);
    expect(await readProductImage(product.id)).toBeNull();
    expect((await getProduct(brand.id, product.id))?.imageUrl).toBeNull();
  });

  it("checks the bytes, not the claimed type", async () => {
    const { brand, product } = await brandProduct();
    await expect(saveProductImage(brand.id, product.id, { type: "image/png", bytes: Buffer.from("<svg onload=alert(1)>") })).rejects.toBeInstanceOf(ImageError);
    await expect(saveProductImage(brand.id, product.id, { type: "image/svg+xml", bytes: PNG })).rejects.toBeInstanceOf(ImageError);
  });

  it("won't let another brand set the photo", async () => {
    const a = await brandProduct();
    const b = await brandProduct();
    await expect(saveProductImage(b.brand.id, a.product.id, { type: "image/png", bytes: PNG })).rejects.toBeInstanceOf(ImageError);
    expect(await readProductImage(a.product.id)).toBeNull();
  });
});
