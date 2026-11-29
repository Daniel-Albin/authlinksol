"use server";
import { and, count, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { BrandError, createBrandForUser } from "@/server/brands";
import { getProduct, ownedLiveTag } from "@/server/dashboard";
import { db } from "@/server/db";
import { tags } from "@/server/db/schema";
import { handleTap } from "@/server/scans";
import { requireBrand, sessionAndBrand } from "@/server/session-brand";
import { brandRevoke, brandSetStolen } from "@/server/brand-tags";
import { ImageError, removeProductImage, saveProductImage } from "@/server/images";
import { chainDeps, publishBrand, publishProductTags } from "@/server/solana";
import { createProduct, provisionTags, tagBaseUrl, virtualTag } from "@/server/tags";

export type FormState = { fieldErrors?: Record<string, string>; error?: string; values?: Record<string, string> } | undefined;

const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();
const isUniqueViolation = (e: unknown) => typeof e === "object" && e !== null && "cause" in e && (e as { cause?: { code?: string } }).cause?.code === "23505";

export async function createBrandAction(_: FormState, fd: FormData): Promise<FormState> {
  const { session } = await sessionAndBrand();
  const values = { name: text(fd, "name"), slug: text(fd, "slug") };
  try {
    await createBrandForUser(session.user.id, values);
  } catch (e) {
    if (e instanceof BrandError) return { fieldErrors: { [e.field]: e.message }, values };
    throw e;
  }
  redirect("/dashboard");
}

export async function createProductAction(_: FormState, fd: FormData): Promise<FormState> {
  const { brand } = await requireBrand();
  const values = { name: text(fd, "name"), sku: text(fd, "sku"), description: text(fd, "description") };
  const fieldErrors: Record<string, string> = {};
  if (!values.name || values.name.length > 120) fieldErrors.name = "Write the product's name, up to 120 characters.";
  if (values.sku.length > 40) fieldErrors.sku = "Keep the product code to 40 characters.";
  if (values.description.length > 500) fieldErrors.description = "Keep the description to 500 characters.";
  if (Object.keys(fieldErrors).length) return { fieldErrors, values };

  let id: string;
  try {
    id = (await createProduct({ manufacturerId: brand.id, name: values.name, sku: values.sku || undefined, description: values.description || undefined })).id;
  } catch (e) {
    if (isUniqueViolation(e)) return { fieldErrors: { sku: "Another product already uses this code." }, values };
    throw e;
  }
  redirect(`/dashboard/products/${id}`);
}

export async function addTagsAction(_: FormState, fd: FormData): Promise<FormState> {
  const { brand } = await requireBrand();
  const productId = text(fd, "productId");
  const values = { count: text(fd, "count"), prefix: text(fd, "prefix").toUpperCase() };
  const product = await getProduct(brand.id, productId);
  if (!product) return { error: "That product isn't in your brand." };

  const n = Number(values.count);
  const fieldErrors: Record<string, string> = {};
  if (!Number.isInteger(n) || n < 1 || n > 100) fieldErrors.count = "Add between 1 and 100 tags at a time.";
  if (values.prefix && !/^[A-Z0-9][A-Z0-9-]{0,11}$/.test(values.prefix)) fieldErrors.prefix = "Use up to 12 letters, digits or dashes.";
  if (Object.keys(fieldErrors).length) return { fieldErrors, values };

  const [existing] = await db.select({ n: count() }).from(tags).where(and(eq(tags.productId, product.id), eq(tags.manufacturerId, brand.id)));
  await provisionTags(brand, product.id, n, values.prefix || undefined, existing!.n + 1);
  redirect(`/dashboard/products/${product.id}`);
}

/** Taps a tag in software exactly as its chip would, then shows the real result. */
export async function testTapAction(fd: FormData): Promise<void> {
  const { brand } = await requireBrand();
  const tag = await ownedLiveTag(brand.id, text(fd, "tagId"));
  if (!tag) redirect("/dashboard/tags");
  const url = new URL(virtualTag(brand, tag).tap(tagBaseUrl(brand)));
  const { scanId } = await handleTap({ slug: brand.slug, e: url.searchParams.get("e"), c: url.searchParams.get("c") });
  redirect(`/scan/${scanId}`);
}

export type TagStatusState = { error?: string } | undefined;

/** Report stolen, clear the report, or revoke: on Solana first when the tag is published. */
export async function setTagStatusAction(_: TagStatusState, fd: FormData): Promise<TagStatusState> {
  const { brand } = await requireBrand();
  const tag = await ownedLiveTag(brand.id, text(fd, "tagId"));
  if (!tag) redirect("/dashboard/tags");
  const intent = text(fd, "intent");
  const deps = tag.onchainAddress ? await chainDeps() : null;
  let res;
  try {
    res =
      intent === "revoke" ? await brandRevoke(brand, tag, deps)
      : intent === "stolen" || intent === "clear" ? await brandSetStolen(brand, tag, intent === "stolen", deps)
      : { ok: false as const, error: "Unknown action." };
  } catch (e) {
    return { error: chainError(e) };
  }
  if (!res.ok) return { error: res.error };
  redirect(`/dashboard/tags/${tag.id}`);
}

export type PublishState = { error?: string } | undefined;

const chainError = (e: unknown) =>
  `Solana didn’t accept it: ${e instanceof Error ? e.message.split("\n")[0]!.slice(0, 160) : "unknown error"}. Try again in a minute.`;

/** Creates the brand's public record on Solana. AuthLink pays the fees. */
export async function publishBrandAction(_: PublishState): Promise<PublishState> {
  const { brand } = await requireBrand();
  const deps = await chainDeps();
  if (!deps) return { error: "Publishing to Solana isn’t set up on this server." };
  try {
    await publishBrand(brand, deps);
  } catch (e) {
    return { error: chainError(e) };
  }
  redirect("/dashboard");
}

export async function publishTagsAction(_: PublishState, fd: FormData): Promise<PublishState> {
  const { brand } = await requireBrand();
  const product = await getProduct(brand.id, text(fd, "productId"));
  if (!product) return { error: "That product isn’t in your brand." };
  const deps = await chainDeps();
  if (!deps) return { error: "Publishing to Solana isn’t set up on this server." };
  try {
    await publishProductTags(brand, product.id, deps);
  } catch (e) {
    return { error: chainError(e) };
  }
  redirect(`/dashboard/products/${product.id}`);
}

export type PhotoResult = { error?: string };

/** Saves a product photo (already resized in the browser). Returns rather than redirects, so the page just refreshes. */
export async function uploadPhotoAction(fd: FormData): Promise<PhotoResult> {
  const { brand } = await requireBrand();
  const file = fd.get("photo");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a photo first." };
  try {
    await saveProductImage(brand.id, text(fd, "productId"), { type: file.type, bytes: Buffer.from(await file.arrayBuffer()) });
  } catch (e) {
    if (e instanceof ImageError) return { error: e.message };
    throw e;
  }
  return {};
}

export async function removePhotoAction(fd: FormData): Promise<PhotoResult> {
  const { brand } = await requireBrand();
  await removeProductImage(brand.id, text(fd, "productId"));
  return {};
}
