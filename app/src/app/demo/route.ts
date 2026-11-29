import { NextResponse, type NextRequest } from "next/server";
import { tapRandomDemoTag } from "@/server/demo";
import { tapMeta } from "@/server/request-meta";

/** "Try a demo tag": a real check on a virtual tag, then the result page. */
export async function GET(request: NextRequest) {
  const scanId = await tapRandomDemoTag(tapMeta(request));
  if (!scanId) return NextResponse.json({ error: "Demo data isn't set up. Run `npm run demo -w @authlink/app`." }, { status: 503 });
  const res = NextResponse.redirect(new URL(`/scan/${scanId}`, request.url), 303);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
