import "server-only";
import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url().default("http://localhost:3001"),
  /** Public base URL. Programmed into every tag, so it must stay stable in production. */
  APP_URL: z.url().default("http://localhost:3001"),
  /** 32 random bytes, base64. Seals keys stored in the database. Losing it makes them unreadable. */
  AUTHLINK_ENCRYPTION_KEY: z.string().min(40),
  /** Salt for hashing scanner IP addresses. */
  AUTHLINK_IP_SALT: z.string().min(16),
  SOLANA_RPC_URL: z.url().default("https://api.devnet.solana.com"),
  /** The program's admin (its upgrade authority): approves brands and pays their fees. A 64-byte secret as a JSON array, like a Solana CLI keypair file. */
  AUTHLINK_ADMIN_KEY: z.string().optional(),
  /** Co-signs ownership claims after a genuine tap. Same format. */
  AUTHLINK_VERIFIER_KEY: z.string().optional(),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

/** Validated on first use, so `next build` doesn't need production secrets. */
export function env(): Env {
  cached ??= schema.parse(process.env);
  return cached;
}
