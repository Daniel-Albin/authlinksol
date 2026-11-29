// Recreates a throwaway `authlink_test` database and applies the migrations before tests run.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";

const ADMIN_URL = process.env.TEST_DATABASE_ADMIN_URL ?? "postgres://authlink:authlink@localhost:5432/authlink";
export const TEST_DATABASE_URL = ADMIN_URL.replace(/\/[^/]+$/, "/authlink_test");

export default async function setup() {
  const admin = new Client({ connectionString: ADMIN_URL });
  await admin.connect().catch((err) => {
    throw new Error(`Can't reach Postgres for tests (${err.message}). Run \`docker compose up -d\` first.`);
  });
  await admin.query("DROP DATABASE IF EXISTS authlink_test WITH (FORCE)");
  await admin.query("CREATE DATABASE authlink_test");
  await admin.end();

  const client = new Client({ connectionString: TEST_DATABASE_URL });
  await client.connect();
  await migrate(drizzle({ client }), { migrationsFolder: new URL("../drizzle", import.meta.url).pathname });
  await client.end();
}
