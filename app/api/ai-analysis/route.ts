import crypto from "crypto";
import { after, NextResponse } from "next/server";
import { z } from "zod";
import { and, eq, gte, lt } from "drizzle-orm";
import { analyses, expenses as expenseTable } from "@/db/schema";
import { fail, withUser, type CurrentUser } from "@/lib/api";
import { startTrace } from "@/lib/aiTrace";
import { summarizeMonth } from "@/lib/budget";
import { canonicalCategory } from "@/lib/categories";
import { monthKey, shiftMonth } from "@/lib/dates";
import { db } from "@/lib/db";
import { analyzeSpending, GEMINI_MODEL, geminiReason, hasGeminiKey, isBusy } from "@/lib/gemini";
import { presentExpense } from "@/lib/expenses";
import { getGoals } from "@/lib/goalStore";
import { goalStatus } from "@/lib/goals";
import { getPlan } from "@/lib/plan";
import { LIMITS, returnAttempt, takeAttempt } from "@/lib/rateLimit";
import { firstIssue, monthSchema } from "@/lib/validation";

export const maxDuration = 60;

const bodySchema = z.object({ month: monthSchema });

/** Only totals, amounts and goals leave the server: no notes, emails, ids or people's names. */
async function spendingData({ id: userId, money }: CurrentUser, month: string) {
  const previous = shiftMonth(month, -1);
  const today = new Date().toISOString().slice(0, 10);
  const [rows, plan, goals] = await Promise.all([
    db()
      .select()
      .from(expenseTable)
      .where(
        and(
          eq(expenseTable.userId, userId),
          gte(expenseTable.date, `${previous}-01`),
          lt(expenseTable.date, `${shiftMonth(month, 1)}-01`)
        )
      ),
    getPlan(userId, money),
    getGoals(userId, money),
  ]);
  const expenses = rows.map((r) => presentExpense(r, money));
  const current = expenses.filter((e) => monthKey(e.date) === month);
  if (current.length === 0) return null;

  const summary = summarizeMonth(expenses, plan, month);
  const before = summarizeMonth(expenses, plan, previous);
  const spentBefore = new Map(before.categories.map((c) => [c.category, c.spent]));

  return {
    currency: money.currency,
    month,
    monthInProgress: monthKey(new Date()) === month,
    monthlyIncome: summary.income,
    totalSpent: summary.spent,
    leftFromIncome: summary.left,
    totalBudget: summary.budgeted,
    previousMonthTotal: before.spent || null,
    categories: summary.categories.map((c) => ({
      category: c.category,
      spent: c.spent,
      numberOfExpenses: c.count,
      budget: c.limit,
      previousMonth: spentBefore.get(c.category) ?? 0,
    })),
    largestExpenses: current
      .map((e) => ({
        date: e.date,
        category: canonicalCategory(e.category),
        amount: e.amount,
      }))
      .sort((a, b) => b.amount - a.amount || a.date.localeCompare(b.date) || a.category.localeCompare(b.category))
      .slice(0, 10),
    savingsGoals: goals.map((g) => {
      const status = goalStatus(g, today);
      return { name: g.name, target: g.target, saved: g.saved, targetDate: g.targetDate, state: status.state, neededPerMonth: status.perMonth };
    }),
  };
}

export const POST = withUser(async (req, user) => {
  const userId = user.id;
  const body = bodySchema.safeParse(await req.json());
  if (!body.success) return fail(400, firstIssue(body.error));
  const { month } = body.data;

  const data = await spendingData(user, month);
  if (!data) return fail(400, "There are no expenses in this month yet");

  // The same data gives the same checksum, so an unchanged month costs nothing.
  const checksum = crypto.createHash("sha256").update(JSON.stringify([GEMINI_MODEL, data])).digest("hex");
  const key = { userId, month, checksum };
  const [cached] = await db()
    .select()
    .from(analyses)
    .where(and(eq(analyses.userId, userId), eq(analyses.month, month), eq(analyses.checksum, checksum)));
  if (cached) return NextResponse.json({ analysis: cached.result, month, cached: true });

  if (!hasGeminiKey()) return fail(503, "AI insights aren't set up yet: GEMINI_API_KEY is missing");
  if (!(await takeAttempt("aiPerUser", userId))) {
    return fail(429, `You've used all ${LIMITS.aiPerUser.max} AI analyses for today. Please try again tomorrow.`);
  }
  if (!(await takeAttempt("aiTotal", "all"))) {
    await returnAttempt("aiPerUser", userId);
    return fail(429, "AI insights have reached today's limit. Please try again tomorrow.");
  }

  const trace = startTrace(userId, "insights");
  let analysis;
  try {
    analysis = await analyzeSpending({ ...data, asOf: new Date().toISOString().slice(0, 10) }, trace.onSpan);
    after(() => trace.end({ status: "done" }));
  } catch (err) {
    after(() => trace.end({ status: "failed", error: err }));
    console.error("Gemini analysis failed:", geminiReason(err));
    await returnAttempt("aiPerUser", userId);
    if (isBusy(err)) return fail(503, "Google's AI is very busy right now. Please try again in a few minutes.");
    return fail(502, "The AI service didn't give a usable answer. Please try again in a minute.");
  }

  await db().insert(analyses).values({ ...key, result: analysis }).onConflictDoNothing();
  return NextResponse.json({ analysis, month, cached: false });
});
