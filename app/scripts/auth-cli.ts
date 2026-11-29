// Only for the Better Auth CLI: `npm run auth:generate` reads this to regenerate
// src/server/db/auth-schema.ts. The running app uses src/server/auth.ts.
import { betterAuth } from "better-auth";
import { baseAuthOptions } from "../src/server/auth-options";

export const auth = betterAuth(baseAuthOptions);
