import { neon } from "@neondatabase/serverless";
import { drizzle as overHttps } from "drizzle-orm/neon-http";
import { drizzle as overTcp, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const globalStore = globalThis as typeof globalThis & { finwiseDb?: NodePgDatabase };

export function databaseUrl() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is missing. Add your Neon connection string to .env.local and restart.");
  return url;
}

export const isNeon = (url: string) => /(^|\.)neon\.(tech|build)$/.test(new URL(url).hostname);

/**
 * Neon is reached over HTTPS, which works on serverless hosts and behind
 * company firewalls. Any other PostgreSQL uses a normal connection pool.
 *
 * Neon over HTTPS runs one statement at a time and has no transactions, so
 * everything that belongs together has to fit in a single statement.
 */
export function db(): NodePgDatabase {
  if (!globalStore.finwiseDb) {
    const url = databaseUrl();
    globalStore.finwiseDb = isNeon(url)
      ? (overHttps(neon(url), { casing: "snake_case" }) as unknown as NodePgDatabase)
      : overTcp(new Pool({ connectionString: url, max: 5, connectionTimeoutMillis: 10_000 }), { casing: "snake_case" });
  }
  return globalStore.finwiseDb;
}

/** Drizzle's own message repeats the query's values, which don't belong in logs. */
export function withoutValues(err: unknown) {
  return err instanceof Error && err.message.startsWith("Failed query") ? (err.cause ?? new Error("Database query failed")) : err;
}
