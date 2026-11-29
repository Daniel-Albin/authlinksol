import { readProductImage } from "@/server/images";

/** A product's photo. Public: shoppers see it on the result page. URLs are versioned, so it caches for good. */
export async function GET(_: Request, ctx: RouteContext<"/images/[productId]">) {
  const { productId } = await ctx.params;
  const image = await readProductImage(productId);
  if (!image) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(image.bytes), {
    headers: {
      "Content-Type": image.contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
