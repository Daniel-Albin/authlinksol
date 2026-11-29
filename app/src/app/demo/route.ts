import { NextResponse, type NextRequest } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/server/db";
import { tags } from "@/server/db/schema";
import { findManufacturerBySlug } from "@/server/manufacturers";
import { handleTap } from "@/server/scans";
import { virtualTag } from "@/server/tags";

const DEMO_SLUG = "highlast";

/**
 * "Try a demo tag": taps one of the demo brand's virtual tags exactly as a phone would, runs the
 * real check on it and sends the visitor to the result. Nothing is skipped or faked after the tap.
 */
export async function GET(request: NextRequest) {
  const m = await findManufacturerBySlug(DEMO_SLUG);
  if (!m) return NextResponse.json({ error: "Demo data isn't set up. Run `npm run demo -w @authlink/app`." }, { status: 503 });

  const pool = await db
    .select()
    .from(tags)
    .where(and(eq(tags.manufacturerId, m.id), inArray(tags.status, ["provisioned", "active"])));
  if (!pool.length) return NextResponse.json({ error: "The demo brand has no tags." }, { status: 503 });

  const tag = pool[Math.floor(Math.random() * pool.length)]!;
  const url = new URL(virtualTag(m, tag).tap("https://authlink.invalid/t/" + m.slug));
  const { scanId } = await handleTap({
    slug: m.slug,
    e: url.searchParams.get("e"),
    c: url.searchParams.get("c"),
    ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    userAgent: request.headers.get("user-agent"),
    country: request.headers.get("x-vercel-ip-country"),
  });

  const res = NextResponse.redirect(new URL(`/scan/${scanId}`, request.url), 303);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
