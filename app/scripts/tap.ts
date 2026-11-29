// Prints the URL a tag would open if you held a phone to it right now: the stand-in for a
// physical tap while AuthLink's tags are simulated. Open it once for "Genuine"; open the same
// URL again to see it caught as a copied link.
//
//   npm run tap -w @authlink/app -- <serial or tag id>     e.g.  npm run tap -w @authlink/app -- STR-0001
import { existsSync } from "node:fs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const which = process.argv[2]?.trim();
if (!which) {
  console.error("Name a tag: npm run tap -w @authlink/app -- <serial or tag id>");
  process.exit(1);
}

const { eq, or } = await import("drizzle-orm");
const { db } = await import("../src/server/db");
const { manufacturers, tags } = await import("../src/server/db/schema");
const { tagBaseUrl, virtualTag } = await import("../src/server/tags");

const isId = /^[0-9a-f-]{36}$/i.test(which);
const found = await db
  .select({ tag: tags, m: manufacturers })
  .from(tags)
  .innerJoin(manufacturers, eq(manufacturers.id, tags.manufacturerId))
  .where(isId ? or(eq(tags.id, which), eq(tags.serial, which)) : eq(tags.serial, which))
  .limit(2);

if (found.length !== 1) {
  console.error(found.length ? `More than one tag has the serial ${which}; use its tag id from the dashboard URL.` : `No tag ${which}.`);
  process.exit(1);
}
const [{ tag, m }] = found as [(typeof found)[number]];
console.log(virtualTag(m, tag).tap(tagBaseUrl(m)));
process.exit(0);
