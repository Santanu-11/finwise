import { and, desc, eq, gte, lte } from "drizzle-orm";
import { expenses } from "@/db/schema";
import type { MoneyView } from "../currency";
import { db } from "../db";
import { presentExpense } from "../expenses";
import { getGoals } from "../goalStore";
import { getPlan } from "../plan";
import type { FinanceData } from "./types";

/** The signed-in user's data. The id comes from the session, so no question or tool call can change it. */
export const financeData = (userId: string, money: MoneyView): FinanceData => ({
  async expenses(from, to) {
    const rows = await db()
      .select()
      .from(expenses)
      .where(and(eq(expenses.userId, userId), gte(expenses.date, from), lte(expenses.date, to)))
      .orderBy(desc(expenses.date), desc(expenses.createdAt), desc(expenses.id));
    return rows.map((r) => presentExpense(r, money));
  },
  plan: () => getPlan(userId, money),
  goals: () => getGoals(userId, money),
});
