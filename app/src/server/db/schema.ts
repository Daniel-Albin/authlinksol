/**
 * AuthLink's own tables. The chain is the source of truth for ownership and tag status; these
 * rows mirror it for fast pages and analytics, and hold what must never go on-chain (keys).
 *
 * Columns ending in "Secret" or "Key" hold values sealed with src/server/vault.ts.
 */
import { sql } from "drizzle-orm";
import { check, customType, index, integer, jsonb, pgEnum, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { organization, user } from "./auth-schema";

export * from "./auth-schema";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const manufacturerStatus = pgEnum("manufacturer_status", ["pending", "active", "suspended"]);

export const manufacturers = pgTable("manufacturers", {
  id: uuid("id").primaryKey(),
  organizationId: text("organization_id")
    .notNull()
    .unique()
    .references(() => organization.id, { onDelete: "restrict" }),
  /** In every tag's URL (/t/<slug>), so it can never change once tags are programmed. */
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  status: manufacturerStatus("status").notNull().default("pending"),
  /** The Solana key AuthLink holds to sign this manufacturer's registrations. */
  authorityAddress: text("authority_address").notNull().unique(),
  authoritySecret: text("authority_secret").notNull(),
  /** Decrypts the UID in every tap. Shared across the manufacturer's tags (it's needed before the UID is known). */
  sdmMetaReadKey: text("sdm_meta_read_key").notNull(),
  /** Per-tag MAC keys are derived from this with AN10922. */
  sdmMasterKey: text("sdm_master_key").notNull(),
  /** The Manufacturer PDA, set once the admin approves and it's created on-chain. */
  onchainAddress: text("onchain_address"),
  createdAt: createdAt(),
});

export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    manufacturerId: uuid("manufacturer_id")
      .notNull()
      .references(() => manufacturers.id),
    name: text("name").notNull(),
    sku: text("sku"),
    description: text("description"),
    imageUrl: text("image_url"),
    attributes: jsonb("attributes").$type<Record<string, string>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [unique().on(t.manufacturerId, t.sku)],
);

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

/** One photo per product, kept in Postgres (small, resized in the browser before upload). */
export const productImages = pgTable("product_images", {
  productId: uuid("product_id")
    .primaryKey()
    .references(() => products.id, { onDelete: "cascade" }),
  contentType: text("content_type").notNull(),
  bytes: bytea("bytes").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const tagStatus = pgEnum("tag_status", ["provisioned", "active", "stolen", "revoked"]);

export const tags = pgTable(
  "tags",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** 7-byte NFC UID as 14 uppercase hex characters. */
    uid: text("uid").notNull().unique(),
    manufacturerId: uuid("manufacturer_id")
      .notNull()
      .references(() => manufacturers.id),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id),
    serial: text("serial"),
    /** "provisioned" = keys written, not registered on-chain yet. */
    status: tagStatus("status").notNull().default("provisioned"),
    /** Highest tap counter accepted. A tap must beat it, which stops copied URLs (replay protection). */
    lastCounter: integer("last_counter").notNull().default(0),
    onchainAddress: text("onchain_address"),
    /** SHA-256 (hex) of the product details at registration; also stored on-chain. */
    metadataHash: text("metadata_hash"),
    registerSignature: text("register_signature"),
    ownerAddress: text("owner_address"),
    createdAt: createdAt(),
    registeredAt: timestamp("registered_at", { withTimezone: true }),
  },
  (t) => [
    index("tags_manufacturer_idx").on(t.manufacturerId),
    check("tags_uid_format", sql`${t.uid} ~ '^[0-9A-F]{14}$'`),
  ],
);

export const scanResult = pgEnum("scan_result", [
  "genuine",
  /** Valid signature but an old counter: a copied URL. */
  "replayed",
  /** Bad signature or garbled data: a forged or cloned tag. */
  "invalid",
  "unknown_tag",
  "revoked",
  "stolen",
]);

export const scans = pgTable(
  "scans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    manufacturerId: uuid("manufacturer_id").references(() => manufacturers.id),
    tagId: uuid("tag_id").references(() => tags.id),
    counter: integer("counter"),
    result: scanResult("result").notNull(),
    country: text("country"),
    city: text("city"),
    /** Salted hash, so scans from one device can be linked without storing IP addresses. */
    ipHash: text("ip_hash"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
  },
  (t) => [index("scans_tag_idx").on(t.tagId, t.createdAt), index("scans_manufacturer_idx").on(t.manufacturerId, t.createdAt)],
);

export const walletKind = pgEnum("wallet_kind", ["custodial", "external"]);

/** A buyer's Solana wallet: one AuthLink holds for them, or their own that they've linked. */
export const wallets = pgTable("wallets", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  kind: walletKind("kind").notNull(),
  address: text("address").notNull().unique(),
  /** Only for custodial wallets. */
  secret: text("secret"),
  createdAt: createdAt(),
});
