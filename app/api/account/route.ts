import { NextResponse } from "next/server";
import bcrypt from "bcrypt";
import { desc, eq } from "drizzle-orm";
import Papa from "papaparse";
import { z } from "zod";
import { aiRuns, analyses, budgets, expenses, feedback, goals, users } from "@/db/schema";
import { fail, withUser } from "@/lib/api";
import { db } from "@/lib/db";
import { clearAttempts, clientIp, takeAttempt } from "@/lib/rateLimit";

const download = (name: string, type: string, body: string) =>
  new Response(body, { headers: { "Content-Type": `${type}; charset=utf-8`, "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" } });

/** Everything that is stored about the user, or with ?format=csv only the expenses, in the format that the import reads. */
export const GET = withUser(async (req, user) => {
  const day = new Date().toISOString().slice(0, 10);
  const mine = await db().select().from(expenses).where(eq(expenses.userId, user.id)).orderBy(desc(expenses.date), desc(expenses.createdAt));

  if (req.nextUrl.searchParams.get("format") === "csv") {
    const rows = mine.map((e) => ({ date: e.date, category: e.category, amount: e.original?.amount ?? e.amount, currency: e.original?.currency ?? e.currency, note: e.note }));
    // Excel would run a note that starts with "=" as a formula. The first character makes it read ₹ and Hindi correctly.
    return download(`finwise-expenses-${day}.csv`, "text/csv", `\ufeff${Papa.unparse({ fields: ["date", "category", "amount", "currency", "note"], data: rows }, { escapeFormulae: true })}`);
  }

  const [[account], budget, savings, insights, opinions, activity] = await Promise.all([
    db()
      .select({ name: users.name, email: users.email, emailVerified: users.emailVerified, currency: users.currency, conversions: users.conversions, weeklyDigest: users.weeklyDigest, createdAt: users.createdAt })
      .from(users)
      .where(eq(users.id, user.id)),
    db().select().from(budgets).where(eq(budgets.userId, user.id)),
    db().select().from(goals).where(eq(goals.userId, user.id)),
    db().select().from(analyses).where(eq(analyses.userId, user.id)),
    db().select().from(feedback).where(eq(feedback.userId, user.id)),
    db().select().from(aiRuns).where(eq(aiRuns.userId, user.id)),
  ]);
  const everything = { exportedAt: new Date(), account, budget: budget[0] ?? null, goals: savings, expenses: mine, insights, feedback: opinions, aiActivity: activity };
  return download(`finwise-data-${day}.json`, "application/json", JSON.stringify(everything, (key, value) => (key === "userId" ? undefined : value), 2));
});

const deleteSchema = z.object({ email: z.string().max(200), password: z.string().max(200).optional() });

/** Deletes the account with everything in it, at once and for good. */
export const DELETE = withUser(async (req, user) => {
  if (user.isDemo) return fail(403, "The demo account is shared, so it can't be deleted");
  const body = deleteSchema.safeParse(await req.json());
  if (!body.success || body.data.email.trim().toLowerCase() !== user.email) return fail(400, "Type the email address of this account");
  if (user.hasPassword) {
    const who = `${user.email}|${clientIp(req.headers.get("x-forwarded-for"))}`;
    if (!(await takeAttempt("loginPerEmail", who))) return fail(429, "Too many attempts. Please try again in 15 minutes.");
    const [{ password }] = await db().select({ password: users.password }).from(users).where(eq(users.id, user.id));
    if (!password || !(await bcrypt.compare(body.data.password ?? "", password))) return fail(400, "This password isn't right");
    await clearAttempts("loginPerEmail", who);
  }
  // Everything else belongs to this row, and the database removes it along with it.
  await db().delete(users).where(eq(users.id, user.id));
  return NextResponse.json({ ok: true });
});
