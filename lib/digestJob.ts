import { createHmac, timingSafeEqual } from "crypto";
import { and, eq, gte, ne, sql } from "drizzle-orm";
import { expenses, users } from "@/db/schema";
import { moneyViewOf } from "./api";
import type { MoneyView } from "./currency";
import { addDays } from "./dates";
import { db } from "./db";
import { DEMO_EMAIL } from "./demoAccount";
import { buildDigest, digestWeek } from "./digest";
import { presentExpense } from "./expenses";
import { getGoals } from "./goalStore";
import { sendMail, siteUrl } from "./mail";
import { getPlan } from "./plan";

const sign = (userId: string) =>
  createHmac("sha256", process.env.NEXTAUTH_SECRET ?? "").update(`unsubscribe:${userId}`).digest("base64url");

const unsubscribeToken = (userId: string) => `${userId}.${sign(userId)}`;

/** Returns the user's id if we made this token. */
export function readUnsubscribeToken(token: string) {
  const [userId, signature = ""] = token.split(".");
  const expected = Buffer.from(sign(userId));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given) ? userId : null;
}

/** Sends one digest. Returns false when it was skipped because there is nothing to report. */
export async function sendDigest(user: { id: string; email: string; money: MoneyView }, today: string, evenIfEmpty = false) {
  const start = digestWeek(today);
  // From the start of the month for the budgets, and a week earlier for the comparison.
  const monthStart = `${addDays(start, 6).slice(0, 7)}-01`;
  const from = [addDays(start, -7), monthStart].sort()[0];
  const [rows, plan, goals] = await Promise.all([
    db().select().from(expenses).where(and(eq(expenses.userId, user.id), gte(expenses.date, from))),
    getPlan(user.id, user.money),
    getGoals(user.id, user.money),
  ]);

  const token = encodeURIComponent(unsubscribeToken(user.id));
  const digest = buildDigest({
    expenses: rows.map((r) => presentExpense(r, user.money)),
    plan,
    goals,
    currency: user.money.currency,
    today,
    dashboardUrl: siteUrl("/dashboard"),
    unsubscribeUrl: siteUrl(`/unsubscribe?token=${token}`),
  });
  if (!digest.hasExpenses && !evenIfEmpty) return false;

  await sendMail({
    to: user.email,
    subject: digest.subject,
    html: digest.html,
    text: digest.text,
    headers: {
      "List-Unsubscribe": `<${siteUrl(`/api/unsubscribe?token=${token}`)}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  });
  return true;
}

/**
 * Sends this week's digest to everyone who hasn't had it yet. Each user is
 * claimed first, so running the job twice never sends the same digest twice.
 */
export async function sendAllDigests(today: string, stopAt: number) {
  const week = digestWeek(today);
  const waiting = and(
    eq(users.weeklyDigest, true),
    ne(users.email, DEMO_EMAIL),
    sql`${users.lastDigestWeek} is distinct from ${week}`
  );
  const result = { sent: 0, skipped: 0, failed: 0, unfinished: false };

  const list = await db().select().from(users).where(waiting);
  for (const user of list) {
    if (Date.now() > stopAt) {
      result.unfinished = true;
      break;
    }
    const claimed = await db()
      .update(users)
      .set({ lastDigestWeek: week })
      .where(and(eq(users.id, user.id), waiting))
      .returning({ id: users.id });
    if (claimed.length === 0) continue;
    try {
      const sent = await sendDigest({ id: user.id, email: user.email, money: moneyViewOf(user) }, today);
      result[sent ? "sent" : "skipped"] += 1;
    } catch (err) {
      console.error("Weekly digest failed:", err instanceof Error ? err.message : err);
      result.failed += 1;
      await db().update(users).set({ lastDigestWeek: null }).where(eq(users.id, user.id)); // the next run tries again
    }
  }
  return result;
}
