import { canonicalCategory } from "./categories";
import { monthKey } from "./dates";
import { roundMoney } from "./currency";
import type { BudgetPlan } from "./types";

export type CategoryStatus = {
  category: string;
  spent: number;
  count: number;
  limit: number | null;
};

export type MonthSummary = {
  month: string;
  spent: number;
  /** Total of all category limits, or null when no limits are set. */
  budgeted: number | null;
  income: number | null;
  /** Income minus spending, or null when no income is set. */
  left: number | null;
  categories: CategoryStatus[];
};

type Item = { category: string; amount: number; date: string | Date; /** For a total of several expenses. */ count?: number };

export function summarizeMonth(expenses: Item[], plan: BudgetPlan, month: string): MonthSummary {
  const map = new Map<string, CategoryStatus>();
  const entry = (name: string) => {
    const category = canonicalCategory(name);
    let row = map.get(category);
    if (!row) {
      row = { category, spent: 0, count: 0, limit: null };
      map.set(category, row);
    }
    return row;
  };

  for (const l of plan.limits) entry(l.category).limit = l.amount;

  let spent = 0;
  for (const e of expenses) {
    if (monthKey(e.date) !== month) continue;
    const row = entry(e.category);
    row.spent = roundMoney(row.spent + Number(e.amount));
    row.count += e.count ?? 1;
    spent = roundMoney(spent + Number(e.amount));
  }

  // Closest to (or furthest over) its limit first, then categories without a limit.
  const pressure = (c: CategoryStatus) => (c.limit ? c.spent / c.limit : -1);
  const categories = [...map.values()].sort(
    (a, b) => pressure(b) - pressure(a) || b.spent - a.spent || a.category.localeCompare(b.category)
  );

  return {
    month,
    spent,
    budgeted: plan.limits.length
      ? roundMoney(plan.limits.reduce((sum, l) => sum + l.amount, 0))
      : null,
    income: plan.monthlyIncome,
    left: plan.monthlyIncome === null ? null : roundMoney(plan.monthlyIncome - spent),
    categories,
  };
}
