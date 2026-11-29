import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { baseAuthOptions } from "./auth-options";
import { db, schema } from "./db";

export const auth = betterAuth({
  ...baseAuthOptions,
  database: drizzleAdapter(db, { provider: "pg", schema }),
  // nextCookies lets server actions set auth cookies; it must be the last plugin.
  plugins: [...baseAuthOptions.plugins, nextCookies()],
});

/** The signed-in user's session, or null. */
export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}
