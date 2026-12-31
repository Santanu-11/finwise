"use client";

import { motion } from "framer-motion";
import { canonicalCategory } from "@/lib/categories";
import { categoryColor } from "@/lib/categoryColor";
import { roundMoney } from "@/lib/currency";
import { monthKey, monthLabel, shiftMonth } from "@/lib/dates";
import { fluid } from "@/lib/motion";
import type { SpendingTotal } from "@/lib/types";
import { useMoney } from "../hooks/useAccount";
import { card, heading } from "./styles";

const MAX_MONTHS = 12;

function totals(expenses: SpendingTotal[], keyOf: (e: SpendingTotal) => string) {
  const map = new Map<string, number>();
  for (const e of expenses) map.set(keyOf(e), roundMoney((map.get(keyOf(e)) ?? 0) + e.amount));
  return map;
}

export default function SpendingCharts({
  expenses,
  month,
  onMonth,
}: {
  expenses: SpendingTotal[];
  month: string;
  onMonth: (month: string) => void;
}) {
  if (expenses.length === 0) return null;
  return (
    <section className="grid grid-cols-1 gap-6 lg:grid-cols-5">
      <Months expenses={expenses} month={month} onMonth={onMonth} />
      <Categories expenses={expenses} />
    </section>
  );
}

/** One column per month, starting at zero. Months without expenses stay visible as gaps. */
function Months({ expenses, month, onMonth }: { expenses: SpendingTotal[]; month: string; onMonth: (month: string) => void }) {
  const { compact, short } = useMoney();
  const byMonth = totals(expenses, (e) => monthKey(e.date));
  const known = [...byMonth.keys()].sort();
  const months = [known[known.length - 1]];
  while (months.length < MAX_MONTHS && months[0] > known[0]) months.unshift(shiftMonth(months[0], -1));
  const highest = Math.max(...months.map((m) => byMonth.get(m) ?? 0));

  return (
    <div className={`${card} flex flex-col lg:col-span-3`}>
      <h2 className={heading}>Month by month</h2>
      <p className="mb-6 text-muted">Choose a column to see that month above.</p>
      <ol className="flex min-h-64 flex-1 items-stretch gap-1.5 sm:gap-3">
        {months.map((m, i) => {
          const amount = byMonth.get(m) ?? 0;
          const current = m === month;
          return (
            <li key={m} className="min-w-0 flex-1">
              <button
                onClick={() => onMonth(m)}
                aria-pressed={current}
                aria-label={`${monthLabel(m)}: ${short(amount)}`}
                className="group flex h-full w-full flex-col items-center gap-2 rounded-xl"
              >
                <span className="flex w-full max-w-20 flex-1 flex-col justify-end">
                  <span
                    className={`text-center text-sm font-semibold text-ink transition-opacity ${months.length > 6 && !current ? "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" : ""}`}
                  >
                    {amount > 0 ? compact(amount) : ""}
                  </span>
                  <motion.span
                    className={`block w-full rounded-t-xl rounded-b-[3px] transition-colors duration-300 ${current ? "bg-action" : "bg-link/45 group-hover:bg-link"}`}
                    initial={{ height: 0 }}
                    animate={{ height: `${(amount / highest) * 86}%` }}
                    transition={{ ...fluid, delay: i * 0.05 }}
                  />
                </span>
                <span className={`text-sm ${current ? "font-semibold text-ink" : "text-muted"}`}>{monthLabel(m).slice(0, 3)}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Categories({ expenses }: { expenses: SpendingTotal[] }) {
  const { short } = useMoney();
  const ranked = [...totals(expenses, (e) => canonicalCategory(e.category))].sort((a, b) => b[1] - a[1]).slice(0, 8);

  return (
    <div className={`${card} lg:col-span-2`}>
      <h2 className={heading}>Since you started</h2>
      <p className="mb-6 text-muted">Your biggest categories over all months.</p>
      <ol className="space-y-3.5">
        {ranked.map(([name, amount], i) => (
          <motion.li key={name} layout transition={fluid}>
            <div className="flex justify-between gap-3 leading-tight">
              <span className="truncate text-body">{name}</span>
              <span className="font-semibold text-ink">{short(amount)}</span>
            </div>
            <motion.div
              className="mt-1.5 h-2 rounded-full"
              style={{ backgroundColor: categoryColor(name) }}
              initial={{ width: 0 }}
              animate={{ width: `${Math.max(1.5, (amount / ranked[0][1]) * 100)}%` }}
              transition={{ ...fluid, delay: i * 0.05 }}
            />
          </motion.li>
        ))}
      </ol>
    </div>
  );
}
