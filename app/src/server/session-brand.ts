import "server-only";
import { redirect } from "next/navigation";
import { getSession } from "./auth";
import { getBrandForUser } from "./brands";

/** The signed-in user and their brand (null before setup). Sends signed-out visitors to sign in. */
export async function sessionAndBrand() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  return { session, brand: await getBrandForUser(session.user.id) };
}

/** For pages that need a brand: sends a user without one to set it up first. */
export async function requireBrand() {
  const { session, brand } = await sessionAndBrand();
  if (!brand) redirect("/dashboard");
  return { session, brand };
}
