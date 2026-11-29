"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSession } from "@/server/auth";
import { claimProduct } from "@/server/claims";
import { refillDemoAfterResponse } from "@/server/demo-refill";
import { env } from "@/server/env";
import { chainDeps } from "@/server/solana";
import { TAP_COOKIE, verifyTapToken } from "@/server/tap-token";

export type ClaimState = { error?: string } | undefined;

export async function claimAction(_: ClaimState, fd: FormData): Promise<ClaimState> {
  const scanId = String(fd.get("scanId") ?? "");
  const session = await getSession();
  if (!session) redirect(`/sign-in?next=${encodeURIComponent(`/scan/${scanId}`)}`);
  const deps = await chainDeps();
  if (!deps) return { error: "Claiming isn’t set up on this server." };
  const token = (await cookies()).get(TAP_COOKIE)?.value;
  const res = await claimProduct({ userId: session.user.id, scanId, tokenScanId: verifyTapToken(env().BETTER_AUTH_SECRET, token) }, deps);
  if (!res.ok) return { error: res.error };
  // If that was a demo tag, a new one takes its place for the next visitor.
  refillDemoAfterResponse();
  redirect(`/scan/${scanId}`);
}
