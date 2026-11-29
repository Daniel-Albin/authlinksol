import "server-only";
import type { NextResponse } from "next/server";
import { env } from "./env";
import type { ScanResult } from "./scans";
import { signTapToken, TAP_COOKIE, TAP_TOKEN_TTL_S } from "./tap-token";

/** After a genuine tap, remember in this browser that it made it (needed to claim the product). */
export function rememberTap(res: NextResponse, scanId: string, result: ScanResult) {
  if (result !== "genuine") return;
  res.cookies.set(TAP_COOKIE, signTapToken(env().BETTER_AUTH_SECRET, scanId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: TAP_TOKEN_TTL_S,
    path: "/",
  });
}
