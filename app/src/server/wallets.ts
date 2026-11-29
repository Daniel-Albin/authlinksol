import "server-only";
import { randomBytes } from "node:crypto";
import { createKeyPairSignerFromPrivateKeyBytes, type Address, type KeyPairSigner } from "@solana/kit";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { wallets } from "./db/schema";
import { secretContext, vault } from "./vault";

/**
 * The Solana wallet AuthLink holds for a shopper who signs in with email. Created on first use;
 * its key is sealed in the vault. (A shopper's own wallet is the other kind; it signs in the browser.)
 */
export async function custodialWallet(userId: string): Promise<{ address: Address; signer: KeyPairSigner }> {
  const [existing] = await db.select().from(wallets).where(eq(wallets.userId, userId)).limit(1);
  if (existing) {
    if (existing.kind !== "custodial" || !existing.secret) throw new Error("this account uses its own wallet");
    const signer = await createKeyPairSignerFromPrivateKeyBytes(vault.open(existing.secret, secretContext.walletSecret(userId)));
    return { address: signer.address, signer };
  }
  const seed = randomBytes(32);
  const signer = await createKeyPairSignerFromPrivateKeyBytes(seed);
  await db
    .insert(wallets)
    .values({ userId, kind: "custodial", address: signer.address, secret: vault.seal(seed, secretContext.walletSecret(userId)) })
    .onConflictDoNothing();
  // A concurrent first claim may have won the insert; read back whichever wallet is stored.
  return custodialWallet(userId);
}

export async function walletAddressOf(userId: string): Promise<Address | null> {
  const [row] = await db.select({ address: wallets.address }).from(wallets).where(eq(wallets.userId, userId)).limit(1);
  return (row?.address as Address | undefined) ?? null;
}
