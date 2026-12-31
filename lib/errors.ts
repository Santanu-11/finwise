import { createHash } from "crypto";
import { lt, sql } from "drizzle-orm";
import { appErrors } from "@/db/schema";
import { db } from "./db";

/** Says what broke without repeating what anybody typed: no quoted values, addresses, ids or numbers. */
export function safeMessage(err: unknown) {
  const { name = "Error", code, message = String(err) } = (err ?? {}) as { name?: string; code?: unknown; message?: string };
  const text = message
    .split("\n")[0]
    .replace(/"[^"]*"|“[^”]*”|'[^']*'|`[^`]*`/g, "…")
    .replace(/\S+@\S+/g, "…")
    .replace(/\S*\d\S*/g, "#");
  return `${name}${typeof code === "string" ? ` ${code}` : ""}: ${text}`.slice(0, 300);
}

/** Counts a crash for the admin page. Never throws, because it runs when something is already broken. */
export async function recordError(place: string, err: unknown) {
  const where = place.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, "[id]").slice(0, 200);
  const message = safeMessage(err);
  const key = createHash("sha256").update(`${where}\n${message}`).digest("hex");
  try {
    await db()
      .insert(appErrors)
      .values({ key, place: where, message })
      .onConflictDoUpdate({ target: appErrors.key, set: { count: sql`${appErrors.count} + 1`, lastSeen: sql`now()` } });
  } catch {
    // The database is probably what broke. The server's log has the error.
  }
}

export const deleteOldErrors = () => db().delete(appErrors).where(lt(appErrors.lastSeen, sql`now() - interval '90 days'`));
