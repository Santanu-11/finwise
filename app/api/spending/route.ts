import { NextResponse } from "next/server";
import { withUser } from "@/lib/api";
import { spendingTotals } from "@/lib/expenses";

/** What was spent per month and category, for the charts, budgets and goals. */
export const GET = withUser(async (_req, user) => NextResponse.json({ spending: await spendingTotals(user.id, user.money) }));
