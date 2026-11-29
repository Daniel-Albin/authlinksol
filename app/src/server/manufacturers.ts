import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { createKeyPairSignerFromPrivateKeyBytes, type KeyPairSigner } from "@solana/kit";
import { eq } from "drizzle-orm";
import { db, type Db } from "./db";
import { manufacturers } from "./db/schema";
import { secretContext, vault } from "./vault";

export type ManufacturerRow = typeof manufacturers.$inferSelect;

export const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;

/**
 * Creates the manufacturer record with fresh keys: a Solana authority key (AuthLink signs their
 * registrations with it) and the two NTAG 424 keys every one of their tags is provisioned from.
 * Starts as "pending" until a platform admin approves it.
 */
/** Anything that can run an insert: the db itself or a transaction. */
export type Executor = Pick<Db, "insert">;

export async function createManufacturer(
  input: { organizationId: string; slug: string; name: string },
  exec: Executor = db,
): Promise<ManufacturerRow> {
  if (!SLUG_PATTERN.test(input.slug)) throw new Error("slug must be 1-40 lowercase letters, digits or dashes");
  const id = randomUUID();
  const authoritySeed = randomBytes(32);
  const authority = await createKeyPairSignerFromPrivateKeyBytes(authoritySeed);

  const [row] = await exec
    .insert(manufacturers)
    .values({
      id,
      organizationId: input.organizationId,
      slug: input.slug,
      name: input.name,
      authorityAddress: authority.address,
      authoritySecret: vault.seal(authoritySeed, secretContext.manufacturerAuthority(id)),
      sdmMetaReadKey: vault.seal(randomBytes(16), secretContext.manufacturerMetaReadKey(id)),
      sdmMasterKey: vault.seal(randomBytes(16), secretContext.manufacturerMasterKey(id)),
    })
    .returning();
  return row!;
}

export async function findManufacturerBySlug(slug: string): Promise<ManufacturerRow | undefined> {
  const [row] = await db.select().from(manufacturers).where(eq(manufacturers.slug, slug)).limit(1);
  return row;
}

/** The two keys needed to check a tap from any of this manufacturer's tags. */
export function sdmKeys(m: ManufacturerRow): { metaReadKey: Buffer; masterKey: Buffer } {
  return {
    metaReadKey: vault.open(m.sdmMetaReadKey, secretContext.manufacturerMetaReadKey(m.id)),
    masterKey: vault.open(m.sdmMasterKey, secretContext.manufacturerMasterKey(m.id)),
  };
}

export async function authoritySigner(m: ManufacturerRow): Promise<KeyPairSigner> {
  return createKeyPairSignerFromPrivateKeyBytes(vault.open(m.authoritySecret, secretContext.manufacturerAuthority(m.id)));
}
