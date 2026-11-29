import { NextResponse, type NextRequest } from "next/server";
import { handleTap } from "@/server/scans";

/**
 * Where every tag points: /t/<manufacturer>?e=…&c=…
 *
 * Verifies the tap once and redirects to /scan/<id>. Doing the check here, not in a page,
 * means refreshing or sharing the result page can't replay the tap and show a real customer
 * a false "copied tag" warning.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/t/[slug]">) {
  const { slug } = await ctx.params;
  const q = request.nextUrl.searchParams;
  const h = request.headers;
  const city = h.get("x-vercel-ip-city");

  const { scanId } = await handleTap({
    slug,
    e: q.get("e"),
    c: q.get("c"),
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    userAgent: h.get("user-agent"),
    country: h.get("x-vercel-ip-country"),
    city: city ? decodeURIComponent(city) : null,
  });

  const res = NextResponse.redirect(new URL(`/scan/${scanId}`, request.url), 303);
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("Referrer-Policy", "no-referrer");
  return res;
}
