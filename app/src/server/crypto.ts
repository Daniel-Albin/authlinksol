/**
 * Encryption at rest for secrets in the database: manufacturers' tag keys and the Solana keys
 * AuthLink holds for manufacturers and buyers.
 *
 * AES-256-GCM with a server key that lives only in the environment. Every secret is sealed
 * with a `context` string (e.g. "manufacturer:42:sdm-meta-read") bound in as associated data, so
 * a sealed value copied into another row or column fails to open instead of being misused.
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const VERSION = "v1";
const IV_LEN = 12;
const TAG_LEN = 16;

export function parseEncryptionKey(base64: string): Buffer {
  const key = Buffer.from(base64, "base64");
  if (key.length !== 32) throw new Error("encryption key must be 32 bytes, base64-encoded");
  return key;
}

export function seal(key: Uint8Array, plaintext: Uint8Array, context: string): string {
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(context, "utf8"));
  const body = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return `${VERSION}.${Buffer.concat([iv, body, cipher.getAuthTag()]).toString("base64url")}`;
}

export function open(key: Uint8Array, sealed: string, context: string): Buffer {
  const [version, payload] = sealed.split(".");
  if (version !== VERSION || !payload) throw new Error("unrecognized sealed value");
  const raw = Buffer.from(payload, "base64url");
  if (raw.length < IV_LEN + TAG_LEN) throw new Error("sealed value is truncated");
  const decipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, IV_LEN));
  decipher.setAAD(Buffer.from(context, "utf8"));
  decipher.setAuthTag(raw.subarray(raw.length - TAG_LEN));
  return Buffer.concat([decipher.update(raw.subarray(IV_LEN, raw.length - TAG_LEN)), decipher.final()]);
}
