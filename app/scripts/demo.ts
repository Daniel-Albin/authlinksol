// Seeds demo data on first run (a manufacturer, two products, five tags), then prints a fresh
// genuine tap URL for every tag. Open one to see what a shopper sees; open it twice to see a
// copied link get caught.
//
//   npm run demo -w @authlink/app
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const { eq } = await import("drizzle-orm");
const { db } = await import("../src/server/db");
const { manufacturers, organization, tags } = await import("../src/server/db/schema");
const { createManufacturer, findManufacturerBySlug } = await import("../src/server/manufacturers");
const { createProduct, provisionTags, tagBaseUrl, virtualTag } = await import("../src/server/tags");

let m = await findManufacturerBySlug("acme");
if (!m) {
  const [org] = await db.insert(organization).values({ id: randomUUID(), name: "Acme Footwear", slug: "acme", createdAt: new Date() }).returning();
  m = await createManufacturer({ organizationId: org!.id, slug: "acme", name: "Acme Footwear" });
  await db.update(manufacturers).set({ status: "active" }).where(eq(manufacturers.id, m.id));
  const runner = await createProduct({
    manufacturerId: m.id,
    name: "Strata Runner",
    sku: "STR-01-GRY",
    description: "Lightweight road running shoe with a recycled knit upper.",
  });
  const boot = await createProduct({
    manufacturerId: m.id,
    name: "Fieldline Boot",
    sku: "FLD-07-BRN",
    description: "Waterproof leather hiking boot, hand-finished in Portugal.",
  });
  await provisionTags(m, runner.id, 3, "STR");
  await provisionTags(m, boot.id, 2, "FLD");
  console.log("Seeded Acme Footwear with 2 products and 5 tags.\n");
}

const rows = await db.select().from(tags).where(eq(tags.manufacturerId, m.id)).orderBy(tags.serial);
for (const t of rows) console.log(`${t.serial}  ${virtualTag(m, t).tap(tagBaseUrl(m))}`);
await db.$client.end();
