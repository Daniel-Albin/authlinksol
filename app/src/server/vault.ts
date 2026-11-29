import "server-only";
import { open, parseEncryptionKey, seal } from "./crypto";
import { env } from "./env";

let key: Buffer | undefined;
const encryptionKey = () => (key ??= parseEncryptionKey(env().AUTHLINK_ENCRYPTION_KEY));

/** Where a sealed value lives. It's bound into the ciphertext, so values can't be swapped between rows. */
export const secretContext = {
  manufacturerAuthority: (id: string) => `manufacturer:${id}:authority`,
  manufacturerMetaReadKey: (id: string) => `manufacturer:${id}:sdm-meta-read`,
  manufacturerMasterKey: (id: string) => `manufacturer:${id}:sdm-master`,
  walletSecret: (userId: string) => `wallet:${userId}:secret`,
};

export const vault = {
  seal: (plaintext: Uint8Array, context: string) => seal(encryptionKey(), plaintext, context),
  open: (sealed: string, context: string) => open(encryptionKey(), sealed, context),
};
