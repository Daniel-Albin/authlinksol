import { NextResponse, type NextRequest } from "next/server";
import { tapRandomDemoTag } from "@/server/demo";
import { refillDemoAfterResponse } from "@/server/demo-refill";
import { tapMeta } from "@/server/request-meta";
import { rememberTap } from "@/server/tap-cookie";

/** "Try a demo tag": a real check on a virtual tag, then the result page. */
export async function GET(request: NextRequest) {
  const tap = await tapRandomDemoTag(tapMeta(request));
  if (!tap) return NextResponse.json({ error: "Demo data isn't set up. Run `npm run demo -w @authlink/app`." }, { status: 503 });
  const res = NextResponse.redirect(new URL(`/scan/${tap.scanId}`, request.url), 303);
  res.headers.set("Cache-Control", "no-store");
  rememberTap(res, tap.scanId, tap.result);
  refillDemoAfterResponse();
  return res;
}
