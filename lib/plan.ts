import { eq, sql } from "drizzle-orm";
import { budgets } from "@/db/schema";
import { toHome, type Currency, type MoneyView } from "./currency";
import { db } from "./db";
import type { BudgetPlan } from "./types";

export async function getPlan(userId: string, view: MoneyView): Promise<BudgetPlan> {
  const [row] = await db().select().from(budgets).where(eq(budgets.userId, userId));
  if (!row) return { monthlyIncome: null, limits: [], version: 0 };
  const convert = (n: number) => toHome(n, row.currency, view);
  return {
    monthlyIncome: row.monthlyIncome === null ? null : convert(row.monthlyIncome),
    limits: row.limits.map((l) => ({ category: l.category, amount: convert(l.amount) })),
    version: row.version,
  };
}

/** Returns false when the plan was changed since `version` was read. */
export async function savePlan(userId: string, currency: Currency, { monthlyIncome, limits }: BudgetPlan, version?: number) {
  const next = { currency, monthlyIncome, limits };
  const saved = await db()
    .insert(budgets)
    .values({ userId, ...next, version: 1 })
    .onConflictDoUpdate({
      target: budgets.userId,
      set: { ...next, version: sql`${budgets.version} + 1` },
      setWhere: version === undefined ? undefined : eq(budgets.version, version),
    })
    .returning({ version: budgets.version });
  return saved.length > 0;
}
