import "server-only";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { manufacturers, member, organization } from "./db/schema";
import { createManufacturer, SLUG_PATTERN, type ManufacturerRow } from "./manufacturers";

/** The brand a user works in (a member of its organization), or null before they set one up. */
export async function getBrandForUser(userId: string): Promise<ManufacturerRow | null> {
  const [row] = await db
    .select({ m: manufacturers })
    .from(member)
    .innerJoin(manufacturers, eq(manufacturers.organizationId, member.organizationId))
    .where(eq(member.userId, userId))
    .limit(1);
  return row?.m ?? null;
}

export class BrandError extends Error {
  constructor(
    readonly field: "name" | "slug",
    message: string,
  ) {
    super(message);
  }
}

/** Creates the brand's organization, makes the user its owner and gives the brand its keys, in one step. */
export async function createBrandForUser(userId: string, input: { name: string; slug: string }): Promise<ManufacturerRow> {
  const name = input.name.trim();
  const slug = input.slug.trim().toLowerCase();
  if (!name || name.length > 64) throw new BrandError("name", "Write your brand's name, up to 64 characters.");
  if (!SLUG_PATTERN.test(slug)) throw new BrandError("slug", "Use 1 to 40 lowercase letters, digits or dashes, starting and ending with a letter or digit.");
  if (await getBrandForUser(userId)) throw new BrandError("name", "You already have a brand.");

  const taken = await db.select({ id: manufacturers.id }).from(manufacturers).where(eq(manufacturers.slug, slug)).limit(1);
  if (taken.length) throw new BrandError("slug", "That address is taken. Try another.");

  return db.transaction(async (tx) => {
    const orgId = randomUUID();
    const now = new Date();
    await tx.insert(organization).values({ id: orgId, name, slug, createdAt: now });
    await tx.insert(member).values({ id: randomUUID(), organizationId: orgId, userId, role: "owner", createdAt: now });
    return createManufacturer({ organizationId: orgId, slug, name }, tx);
  });
}

/** A starting address for the tag URL, from the brand's name. */
export function slugFromName(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}
