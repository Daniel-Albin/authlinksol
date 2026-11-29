"use server";
import { redirect } from "next/navigation";
import { getSession } from "@/server/auth";
import { reportStolen, transferProduct } from "@/server/owners";
import { chainDeps } from "@/server/solana";

export type OwnerState = { error?: string; done?: string } | undefined;

const failed = (e: unknown) => `Solana didn’t accept it: ${e instanceof Error ? e.message.split("\n")[0]!.slice(0, 140) : "unknown error"}. Try again in a minute.`;

async function prepare() {
  const session = await getSession();
  if (!session) redirect("/sign-in?next=/owned");
  return { userId: session.user.id, deps: await chainDeps() };
}

export async function transferAction(_: OwnerState, fd: FormData): Promise<OwnerState> {
  const { userId, deps } = await prepare();
  if (!deps) return { error: "Transfers aren’t set up on this server." };
  const toEmail = String(fd.get("email") ?? "");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(toEmail.trim())) return { error: "Write the new owner’s email address." };
  try {
    const res = await transferProduct({ userId, tagId: String(fd.get("tagId") ?? ""), toEmail }, deps);
    if (!res.ok) return { error: res.error };
  } catch (e) {
    return { error: failed(e) };
  }
  redirect("/owned");
}

export async function stolenAction(_: OwnerState, fd: FormData): Promise<OwnerState> {
  const { userId, deps } = await prepare();
  if (!deps) return { error: "Reporting isn’t set up on this server." };
  const tagId = String(fd.get("tagId") ?? "");
  try {
    const res = await reportStolen({ userId, tagId, stolen: fd.get("stolen") === "true" }, deps);
    if (!res.ok) return { error: res.error };
  } catch (e) {
    return { error: failed(e) };
  }
  redirect(`/owned/${tagId}`);
}
