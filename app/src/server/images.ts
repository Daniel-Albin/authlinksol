import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "./db";
import { productImages, products } from "./db/schema";

export const MAX_IMAGE_BYTES = 900_000;

/** Checked against the file's first bytes, not the type the browser claims. */
const SIGNATURES: Record<string, (b: Buffer) => boolean> = {
  "image/webp": (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP",
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/png": (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
};

export class ImageError extends Error {}

/** Stores or replaces a product's photo, for the brand that owns the product. */
export async function saveProductImage(manufacturerId: string, productId: string, file: { type: string; bytes: Buffer }): Promise<void> {
  const check = SIGNATURES[file.type];
  if (!check || !check(file.bytes)) throw new ImageError("Use a JPG, PNG or WebP photo.");
  if (file.bytes.length > MAX_IMAGE_BYTES) throw new ImageError("That photo is too large even after resizing. Try a smaller one.");
  const [owned] = await db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.id, productId), eq(products.manufacturerId, manufacturerId)));
  if (!owned) throw new ImageError("That product isn’t in your brand.");

  await db.transaction(async (tx) => {
    await tx
      .insert(productImages)
      .values({ productId, contentType: file.type, bytes: file.bytes })
      .onConflictDoUpdate({ target: productImages.productId, set: { contentType: file.type, bytes: file.bytes, updatedAt: new Date() } });
    // A new URL per upload, so the image can be cached for good.
    await tx.update(products).set({ imageUrl: `/images/${productId}?v=${Date.now()}` }).where(eq(products.id, productId));
  });
}

export async function removeProductImage(manufacturerId: string, productId: string): Promise<void> {
  const [owned] = await db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.id, productId), eq(products.manufacturerId, manufacturerId)));
  if (!owned) return;
  await db.delete(productImages).where(eq(productImages.productId, productId));
  await db.update(products).set({ imageUrl: null }).where(eq(products.id, productId));
}

export async function readProductImage(productId: string): Promise<{ contentType: string; bytes: Buffer } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(productId)) return null;
  const [row] = await db.select({ contentType: productImages.contentType, bytes: productImages.bytes }).from(productImages).where(eq(productImages.productId, productId));
  return row ?? null;
}
