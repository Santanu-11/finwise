import { and, eq, gt, lt, sql } from "drizzle-orm";
import { rateLimits } from "@/db/schema";
import { db } from "./db";

const MINUTE = 60_000;

// Counters live in the database because serverless instances don't share memory.
export const LIMITS = {
  aiPerUser: { max: Number(process.env.AI_DAILY_LIMIT_PER_USER) || 10, windowMs: 24 * 60 * MINUTE },
  aiTotal: { max: Number(process.env.AI_DAILY_LIMIT_TOTAL) || 200, windowMs: 24 * 60 * MINUTE },
  askPerUser: { max: Number(process.env.ASK_DAILY_LIMIT_PER_USER) || 30, windowMs: 24 * 60 * MINUTE },
  askTotal: { max: Number(process.env.ASK_DAILY_LIMIT_TOTAL) || 300, windowMs: 24 * 60 * MINUTE },
  loginPerEmail: { max: 10, windowMs: 15 * MINUTE },
  loginPerIp: { max: 100, windowMs: 15 * MINUTE },
  register: { max: 10, windowMs: 60 * MINUTE },
  mailPerEmail: { max: 5, windowMs: 60 * MINUTE },
  mailPerIp: { max: 20, windowMs: 60 * MINUTE },
  rates: { max: 300, windowMs: 60 * MINUTE },
  feedback: { max: 40, windowMs: 24 * 60 * MINUTE },
  browserErrors: { max: 20, windowMs: 60 * MINUTE },
  demo: { max: 30, windowMs: 60 * MINUTE },
};

type LimitName = keyof typeof LIMITS;

function keyFor(name: LimitName, who: string) {
  const window = Math.floor(Date.now() / LIMITS[name].windowMs);
  return { key: `${name}:${who}:${window}`, expiresAt: new Date((window + 1) * LIMITS[name].windowMs) };
}

/** Counts one attempt. Returns false once the limit is used up. */
export async function takeAttempt(name: LimitName, who: string) {
  const [{ count }] = await db()
    .insert(rateLimits)
    .values({ ...keyFor(name, who), count: 1 })
    .onConflictDoUpdate({ target: rateLimits.key, set: { count: sql`${rateLimits.count} + 1` } })
    .returning({ count: rateLimits.count });
  // A new counter is a good moment to clear out the ones that have expired.
  if (count === 1) await db().delete(rateLimits).where(lt(rateLimits.expiresAt, new Date()));
  return count <= LIMITS[name].max;
}

/** Gives one attempt back, for example when Gemini was down. */
export async function returnAttempt(name: LimitName, who: string) {
  await db()
    .update(rateLimits)
    .set({ count: sql`${rateLimits.count} - 1` })
    .where(and(eq(rateLimits.key, keyFor(name, who).key), gt(rateLimits.count, 0)));
}

export async function clearAttempts(name: LimitName, who: string) {
  await db().delete(rateLimits).where(eq(rateLimits.key, keyFor(name, who).key));
}

/** Vercel sets x-forwarded-for itself, so visitors can't fake it there. */
export function clientIp(forwardedFor: string | null | undefined) {
  return forwardedFor?.split(",")[0].trim() || "unknown";
}
