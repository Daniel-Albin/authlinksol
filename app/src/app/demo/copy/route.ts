import { NextResponse, type NextRequest } from "next/server";
import { replayDemoScan } from "@/server/demo";
import { tapMeta } from "@/server/request-meta";

/** "Open a copied link": replays a genuine demo tap so the visitor sees it caught. */
export async function GET(request: NextRequest) {
  const from = request.nextUrl.searchParams.get("from") ?? "";
  const scanId = await replayDemoScan(from, tapMeta(request));
  const target = scanId ? `/scan/${scanId}` : "/demo";
  const res = NextResponse.redirect(new URL(target, request.url), 303);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
