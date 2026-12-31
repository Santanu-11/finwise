import { canonicalCategory } from "./categories";
import { roundMoney } from "./currency";
import { monthKey, shiftMonth } from "./dates";
import { goalStatus } from "./goals";
import type { BudgetPlan, Goal } from "./types";

type Item = { category: string; amount: number; date: string };

const HISTORY_MONTHS = 3;
/** How far back the expenses have to go for the functions below. */
export const historyStart = (today: string) => `${shiftMonth(today.slice(0, 7), -HISTORY_MONTHS - 1)}-01`;

const sum = (items: Item[]) => roundMoney(items.reduce((total, e) => total + e.amount, 0));

/**
 * The complete months that say what is usual: up to three before this one. The
 * month somebody started in is left out when it only holds its last weeks.
 */
export function usualMonths(expenses: Item[], today: string) {
  const inMonth = (month: string) => expenses.filter((e) => monthKey(e.date) === month);
  const months: string[] = [];
  for (let back = 1; back <= HISTORY_MONTHS; back++) {
    const month = shiftMonth(today.slice(0, 7), -back);
    const items = inMonth(month);
    if (items.length === 0) continue;
    const firstDay = Math.min(...items.map((e) => Number(e.date.slice(8, 10))));
    if (firstDay > 7 && inMonth(shiftMonth(month, -1)).length === 0) continue;
    months.push(month);
  }
  return months.reverse();
}

/**
 * What this month will cost in total: what is spent so far, plus what was
 * usually spent after this day of the month. Unlike "spent per day times days",
 * this isn't thrown off by rent on the first.
 */
export function forecastMonth(expenses: Item[], plan: BudgetPlan, today: string) {
  const month = today.slice(0, 7);
  const basedOn = usualMonths(expenses, today);
  const names = new Set([...expenses.map((e) => canonicalCategory(e.category)), ...plan.limits.map((l) => l.category)]);

  const categories = [...names].map((category) => {
    const own = expenses.filter((e) => canonicalCategory(e.category) === category);
    const current = own.filter((e) => monthKey(e.date) === month);
    const spentSoFar = sum(current.filter((e) => e.date <= today));
    const alreadyEntered = sum(current.filter((e) => e.date > today));
    const usualRest = basedOn.length
      ? sum(own.filter((e) => basedOn.includes(monthKey(e.date)) && e.date.slice(8) > today.slice(8))) / basedOn.length
      : 0;
    const expectedTotal = roundMoney(spentSoFar + Math.max(alreadyEntered, usualRest));
    const budget = plan.limits.find((l) => l.category === category)?.amount ?? null;
    return { category, spentSoFar, expectedTotal, budget, expectedOverBudget: budget === null ? null : Math.max(0, roundMoney(expectedTotal - budget)) };
  });

  const total = (key: "spentSoFar" | "expectedTotal") => roundMoney(categories.reduce((s, c) => s + c[key], 0));
  const expectedTotal = total("expectedTotal");
  return {
    month,
    today,
    basedOn,
    spentSoFar: total("spentSoFar"),
    expectedTotal,
    income: plan.monthlyIncome,
    expectedLeft: plan.monthlyIncome === null ? null : roundMoney(plan.monthlyIncome - expectedTotal),
    categories: categories
      .filter((c) => c.expectedTotal > 0 || c.budget !== null)
      .sort((a, b) => b.expectedTotal - a.expectedTotal || a.category.localeCompare(b.category)),
  };
}

const LOOK_AHEAD_MONTHS = 24;

/** Whether `amount` can come out of what is left over between now and the end of `byMonth`. */
export function affordability(expenses: Item[], plan: BudgetPlan, goals: Goal[], today: string, amount: number, byMonth: string) {
  if (plan.monthlyIncome === null) return { verdict: "unknown" as const, missing: "monthly income" };
  const basedOn = usualMonths(expenses, today);
  if (basedOn.length === 0) return { verdict: "unknown" as const, missing: "at least one complete month of expenses" };

  const usualSpending = roundMoney(sum(expenses.filter((e) => basedOn.includes(monthKey(e.date)))) / basedOn.length);
  const usuallyLeft = roundMoney(plan.monthlyIncome - usualSpending);
  const leftThisMonth = forecastMonth(expenses, plan, today).expectedLeft!;

  const active = goals.map((g) => goalStatus(g, today)).filter((g) => g.state === "active" && g.perMonth !== null);
  // `count` months from now, this month included.
  const after = (count: number) => {
    const leftOver = roundMoney(leftThisMonth + usuallyLeft * (count - 1));
    const forGoals = roundMoney(active.reduce((s, g) => s + Math.min(g.remaining, g.perMonth! * count), 0));
    return { leftOver, forGoals, free: roundMoney(leftOver - forGoals) };
  };

  const thisMonth = today.slice(0, 7);
  let count = 1;
  while (shiftMonth(thisMonth, count - 1) < byMonth && count < LOOK_AHEAD_MONTHS) count++;
  const then = after(count);

  let earliest: string | null = null;
  for (let n = 1; n <= LOOK_AHEAD_MONTHS && !earliest; n++) if (after(n).free >= amount) earliest = shiftMonth(thisMonth, n - 1);

  return {
    verdict: then.free >= amount ? ("yes" as const) : then.leftOver >= amount ? ("only with money meant for goals" as const) : ("no" as const),
    amount,
    byEndOf: shiftMonth(thisMonth, count - 1),
    monthlyIncome: plan.monthlyIncome,
    usualMonthlySpending: usualSpending,
    usuallyLeftPerMonth: usuallyLeft,
    leftOverByThen: then.leftOver,
    neededForGoalsByThen: then.forGoals,
    freeByThen: then.free,
    shortBy: Math.max(0, roundMoney(amount - then.free)),
    shortByEvenWithGoalMoney: Math.max(0, roundMoney(amount - then.leftOver)),
    // Said apart, because “free” was reported as what remains after buying it.
    freeAfterPayingForIt: then.free >= amount ? roundMoney(then.free - amount) : null,
    earliestMonthWithoutTouchingGoals: earliest,
    basedOn,
    notIncluded: "Money already in the bank, and one-off income or costs that aren't in FinWise",
  };
}
