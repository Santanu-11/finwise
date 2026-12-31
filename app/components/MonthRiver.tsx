"use client";

import Link from "next/link";
import { summarizeMonth } from "@/lib/budget";
import { categoryColor } from "@/lib/categoryColor";
import { roundMoney } from "@/lib/currency";
import type { BudgetPlan, SpendingTotal } from "@/lib/types";
import { useMoney } from "../hooks/useAccount";
import MonthSwitch from "./MonthSwitch";
import River, { type Stream } from "./River";
import RollingNumber from "./RollingNumber";
import { card, textLink } from "./styles";

const MAX_STREAMS = 7;

/** Where one month's income went, and what is left of it. */
export default function MonthRiver({
  expenses,
  plan,
  month,
  onMonth,
}: {
  expenses: SpendingTotal[];
  plan: BudgetPlan;
  month: string;
  onMonth: (month: string) => void;
}) {
  const { short } = useMoney();
  const s = summarizeMonth(expenses, plan, month);
  const spending = s.categories.filter((c) => c.spent > 0).sort((a, b) => b.spent - a.spent);

  const shown = spending.length > MAX_STREAMS + 1 ? spending.slice(0, MAX_STREAMS) : spending;
  const rest = roundMoney(spending.slice(shown.length).reduce((sum, c) => sum + c.spent, 0));
  const streams: Stream[] = shown.map((c) => ({
    name: c.category,
    amount: c.spent,
    color: categoryColor(c.category),
    note: c.limit !== null && c.spent > c.limit ? `${short(roundMoney(c.spent - c.limit))} over` : undefined,
  }));
  if (rest > 0) streams.push({ name: "Everything else", amount: rest, color: "#809398" });
  if (s.left !== null && s.left > 0) streams.push({ name: "Yours to keep", amount: s.left, color: "var(--ink)" });

  return (
    <section className={`${card} space-y-8`} aria-label="This month's money">
      <div className="flex flex-col-reverse gap-6 md:flex-row md:items-start md:justify-between">
        <div>
          <p className="text-lg text-muted">Spent this month</p>
          <RollingNumber text={short(s.spent)} className="wide font-bold text-ink" fit={76} max={4.5} />
          <p className="mt-2 text-lg text-body">
            {s.left === null ? (
              <>
                <Link href="/budgets" className={textLink}>
                  Add your income
                </Link>{" "}
                to see what you get to keep.
              </>
            ) : s.left >= 0 ? (
              `${short(s.left)} of your ${short(s.income!)} income is still yours.`
            ) : (
              <span className="font-semibold text-bad">
                That&apos;s {short(-s.left)} more than your {short(s.income!)} income.
              </span>
            )}
          </p>
        </div>
        <MonthSwitch month={month} onChange={onMonth} />
      </div>

      {streams.length > 0 ? (
        <River streams={streams} format={short} />
      ) : (
        <p className="rounded-2xl bg-canvas px-6 py-14 text-center text-lg text-muted">
          Nothing has flowed out in this month. Add an expense below and watch its stream appear here.
        </p>
      )}
    </section>
  );
}
