import { expenses } from "@/db/schema";
import { changedElsewhere, fail, idFor } from "../api";
import { formatMoney, roundMoney, type MoneyView } from "../currency";
import { db } from "../db";
import { toStoredExpenses } from "../expenses";
import { updateGoal } from "../goalStore";
import { getPlan, savePlan } from "../plan";
import { budgetSchema, firstIssue } from "../validation";
import type { Action } from "./actions";

/** Runs after the user pressed the button, with the same checks as the normal forms. Returns a response only when it failed. */
export async function runAction(action: Action, user: { id: string; money: MoneyView }, request?: string): Promise<Response | null> {
  const home = user.money.currency;
  if (action.type === "add_expense") {
    const [stored] = await toStoredExpenses([action.expense], home);
    await db().insert(expenses).values({ ...stored, id: idFor(user.id, request), userId: user.id }).onConflictDoNothing();
    return null;
  }
  if (action.currency !== home) return fail(409, "Your home currency has changed since then. Please ask again.");

  if (action.type === "set_budget") {
    // Only this category changes. If the plan is saved elsewhere at the same moment, start again from the new one.
    for (let attempt = 0; attempt < 5; attempt++) {
      const plan = await getPlan(user.id, user.money);
      const others = plan.limits.filter((l) => l.category !== action.category);
      const parsed = budgetSchema.safeParse({ ...plan, limits: [...others, { category: action.category, amount: action.amount }] });
      if (!parsed.success) return fail(400, firstIssue(parsed.error));
      if (await savePlan(user.id, home, parsed.data, plan.version)) return null;
    }
    return changedElsewhere("budget");
  }

  const res = await updateGoal(action.goalId, user, (goal) => {
    const saved = roundMoney(goal.saved + action.amount);
    return saved < 0 ? `This goal only has ${formatMoney(goal.saved, home)} in it` : { saved };
  }, { request });
  return res.ok ? null : res;
}
