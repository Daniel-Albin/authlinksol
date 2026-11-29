/**
 * Better Auth options that don't touch the database or env. Shared by the real server
 * instance (auth.ts) and the schema generator (scripts/auth-cli.ts), so both always agree
 * on which plugins, and therefore which tables, exist.
 */
import type { BetterAuthOptions } from "better-auth";
import { admin, organization } from "better-auth/plugins";

export const baseAuthOptions = {
  appName: "AuthLink",
  emailAndPassword: { enabled: true, minPasswordLength: 10 },
  plugins: [
    // Platform admins (user.role = "admin") approve and suspend manufacturers.
    admin(),
    // Each manufacturer is an organization, so a brand can have several team members.
    organization(),
  ],
} satisfies BetterAuthOptions;
