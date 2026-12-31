import { readFileSync } from "fs";
import path from "path";
import type { ToolContext } from "../lib/agent/types";
import type { BudgetPlan, Expense, Goal } from "../lib/types";

type Account = { plan: BudgetPlan; goals: Goal[]; expenses: Expense[] };
type Data = { today: string; currency: "INR"; accounts: Record<AccountName, Account> };
/** `main` has a year of expenses, `new` has two expenses and nothing else. */
export type AccountName = "main" | "new";

/** Never changes, not even its date. Otherwise two runs couldn't be compared. */
export const DATA = JSON.parse(readFileSync(path.join(import.meta.dirname, "data.json"), "utf8")) as Data;

export function contextFor(name: AccountName): ToolContext {
  const { plan, goals, expenses } = DATA.accounts[name];
  return {
    today: DATA.today,
    currency: DATA.currency,
    data: {
      expenses: async (from, to) => expenses.filter((e) => e.date >= from && e.date <= to).reverse(),
      plan: async () => plan,
      goals: async () => goals,
    },
  };
}
