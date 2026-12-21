import "server-only";
import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { env } from "@/lib/config/env";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/**
 * One shared connection per server instance.
 *  - DATABASE_URL set  -> postgres-js (Supabase in production; use the pooled "transaction" URL on Vercel)
 *  - DATABASE_URL empty -> embedded PGlite on disk (zero-setup local dev), migrations applied automatically
 */
const globalForDb = globalThis as unknown as { __db?: Promise<Db> };

export function getDb(): Promise<Db> {
  if (!globalForDb.__db) {
    // Don't cache a failed start-up (e.g. the database was briefly unreachable): the next request tries again.
    globalForDb.__db = createDb().catch((err) => {
      globalForDb.__db = undefined;
      throw err;
    });
  }
  return globalForDb.__db;
}

async function createDb(): Promise<Db> {
  const e = env();
  const migrationsFolder = path.resolve(/*turbopackIgnore: true*/ process.cwd(), "drizzle");
  if (e.DATABASE_URL && !e.DATABASE_URL.startsWith("pglite:")) {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    // prepare:false is required for Supabase's transaction pooler (PgBouncer).
    const client = postgres(e.DATABASE_URL, { prepare: false, max: 5, idle_timeout: 20, onnotice: () => {} });
    const db = drizzle(client, { schema });
    if (e.DB_AUTO_MIGRATE === "true") {
      // Drizzle records applied migrations in its own table, so this is a no-op once up to date.
      const { migrate } = await import("drizzle-orm/postgres-js/migrator");
      try {
        await migrate(db, { migrationsFolder });
      } catch (err) {
        // Two serverless instances starting together can race on the first migration. The other one has applied it
        // by now, so a retry is a no-op; a real migration error fails again and is thrown.
        await new Promise((r) => setTimeout(r, 2500));
        await migrate(db, { migrationsFolder }).catch(() => {
          throw err;
        });
      }
    }
    return db as unknown as Db;
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dir = path.resolve(/*turbopackIgnore: true*/ process.cwd(), e.DATABASE_URL?.startsWith("pglite:") ? e.DATABASE_URL.slice("pglite:".length) : e.PGLITE_DATA_DIR);
  const { mkdirSync } = await import("node:fs");
  mkdirSync(path.dirname(dir), { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder });
  return db as unknown as Db;
}
