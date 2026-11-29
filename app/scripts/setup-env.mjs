// Creates app/.env.local with fresh random secrets for local development. Never overwrites.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const target = new URL("../.env.local", import.meta.url);
if (existsSync(target)) {
  console.log(".env.local already exists; leaving it alone.");
  process.exit(0);
}
const filled = readFileSync(new URL("../.env.example", import.meta.url), "utf8")
  .replace(/^BETTER_AUTH_SECRET=$/m, `BETTER_AUTH_SECRET=${randomBytes(32).toString("base64url")}`)
  .replace(/^AUTHLINK_ENCRYPTION_KEY=$/m, `AUTHLINK_ENCRYPTION_KEY=${randomBytes(32).toString("base64")}`)
  .replace(/^AUTHLINK_IP_SALT=$/m, `AUTHLINK_IP_SALT=${randomBytes(16).toString("base64url")}`);
writeFileSync(target, filled, { mode: 0o600 });
console.log("Wrote app/.env.local");
