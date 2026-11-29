import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

// One pool per server process. Kept on globalThis so dev hot reloads don't leak connections.
const g = globalThis as unknown as { authlinkPool?: Pool };
const pool = (g.authlinkPool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 10 }));

export const db = drizzle({ client: pool, schema });
export type Db = typeof db;
export { schema };
