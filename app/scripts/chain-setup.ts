// One-time setup after the program is deployed: puts the admin and verifier keys in .env.local
// (keeping any already there) and initializes the program's config on SOLANA_RPC_URL.
//
//   npm run chain:setup -w @authlink/app
//
// The admin key is the deployer's (~/.config/solana/id.json): the program only lets its upgrade
// authority initialize. Never commit .env.local.
import { getAddressEncoder, createKeyPairSignerFromPrivateKeyBytes } from "@solana/kit";
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const ENV = ".env.local";
if (existsSync(ENV)) process.loadEnvFile(ENV);

async function newSecretJson(): Promise<string> {
  const seed = randomBytes(32);
  const signer = await createKeyPairSignerFromPrivateKeyBytes(seed);
  return JSON.stringify([...seed, ...getAddressEncoder().encode(signer.address)]);
}

const added: string[] = [];
if (!process.env.AUTHLINK_ADMIN_KEY) {
  const file = join(homedir(), ".config/solana/id.json");
  if (!existsSync(file)) throw new Error(`${file} not found: it's the deployer key, which is the program's admin`);
  process.env.AUTHLINK_ADMIN_KEY = readFileSync(file, "utf8").trim();
  appendFileSync(ENV, `\nAUTHLINK_ADMIN_KEY=${process.env.AUTHLINK_ADMIN_KEY}\n`, { mode: 0o600 });
  added.push("AUTHLINK_ADMIN_KEY");
}
if (!process.env.AUTHLINK_VERIFIER_KEY) {
  process.env.AUTHLINK_VERIFIER_KEY = await newSecretJson();
  appendFileSync(ENV, `AUTHLINK_VERIFIER_KEY=${process.env.AUTHLINK_VERIFIER_KEY}\n`, { mode: 0o600 });
  added.push("AUTHLINK_VERIFIER_KEY");
}
if (added.length) console.log(`Added ${added.join(" and ")} to ${ENV}. Restart the dev server to pick them up.`);

const { signerFromSecret, ensureConfig } = await import("../src/server/solana/chain");
const { rpcTransport } = await import("../src/server/solana/transport");
const url = process.env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com";
const deps = {
  transport: rpcTransport(url),
  admin: await signerFromSecret(process.env.AUTHLINK_ADMIN_KEY!),
  verifier: await signerFromSecret(process.env.AUTHLINK_VERIFIER_KEY!),
};
console.log(`Admin ${deps.admin.address}, verifier ${deps.verifier.address}, cluster ${url}`);
console.log(`Program config: ${await ensureConfig(deps)}`);
