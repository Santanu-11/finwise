import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { expenses } from "@/db/schema";
import { db, withoutValues } from "@/lib/db";

export const dynamic = "force-dynamic";

/** For uptime monitors, and to check a new deployment. Reads a column of the latest migration, so forgotten migrations show up too. */
export async function GET() {
  const version = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local";
  const started = Date.now();
  try {
    await db().select({ version: expenses.version }).from(expenses).where(sql`false`);
    return NextResponse.json({ ok: true, version, databaseMs: Date.now() - started }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("Health check failed:", withoutValues(err));
    return NextResponse.json({ ok: false, version }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
