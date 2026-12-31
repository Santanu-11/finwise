import { neon } from "@neondatabase/serverless";
import { drizzle as overHttps } from "drizzle-orm/neon-http";
import { migrate as migrateOverHttps } from "drizzle-orm/neon-http/migrator";
import { drizzle as overTcp } from "drizzle-orm/node-postgres";
import { migrate as migrateOverTcp } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { databaseUrl, isNeon, withoutValues } from "../lib/db";

// Creates the tables, or updates them to the latest version. Safe to run again.
const options = { migrationsFolder: "db/migrations" };

async function main() {
  // Vercel also builds previews of other branches. They must not change the live tables.
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") return console.log("This is a preview, so the database stays as it is");
  const url = databaseUrl();
  console.log(`Preparing the database at ${new URL(url).hostname}…`);
  if (isNeon(url)) {
    await migrateOverHttps(overHttps(neon(url)), options);
  } else {
    const pool = new Pool({ connectionString: url, connectionTimeoutMillis: 10_000 });
    await migrateOverTcp(overTcp(pool), options).finally(() => pool.end());
  }
  console.log("✅ The database is ready");
}

main().catch((err) => {
  const cause = withoutValues(err);
  console.error("❌ The database could not be prepared:", cause instanceof Error ? cause.message : cause);
  process.exit(1);
});
