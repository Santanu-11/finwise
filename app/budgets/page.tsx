"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import BudgetBar from "../components/BudgetBar";
import BudgetForm from "../components/BudgetForm";
import MonthSwitch from "../components/MonthSwitch";
import Notice from "../components/Notice";
import Page, { Loading } from "../components/Page";
import RollingNumber from "../components/RollingNumber";
import { card, heading, primary, secondary } from "../components/styles";
import { useApi } from "../hooks/useApi";
import { useMoney, useSignedIn } from "../hooks/useAccount";
import { summarizeMonth } from "@/lib/budget";
import { canonicalCategory } from "@/lib/categories";
import { categoryColor } from "@/lib/categoryColor";
import { todayLocal } from "@/lib/dates";
import { fluid, snappy } from "@/lib/motion";
import type { BudgetPlan, SpendingTotal } from "@/lib/types";

export default function BudgetsPage() {
  const { signedIn, settings, error: accountError } = useSignedIn();
  const expenses = useApi<{ spending: SpendingTotal[] }>("/api/spending", signedIn);
  const budget = useApi<{ plan: BudgetPlan }>("/api/budget", signedIn);
  const [month, setMonth] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const error = accountError || expenses.error || budget.error;
  const ready = settings !== null;

  const loaded = ready && expenses.data && budget.data;
  const started = budget.data && (budget.data.plan.limits.length > 0 || budget.data.plan.monthlyIncome !== null);

  return (
    <Page
      title="Budgets"
      intro="Set your income and a limit for each category, then see how every month compares."
      actions={
        loaded &&
        !editing && (
          <button onClick={() => setEditing(true)} className={`${started ? secondary : primary} self-start md:self-auto`}>
            {started ? "Edit Budgets" : "Set Budgets"}
          </button>
        )
      }
    >
      {error && <Notice>{error}</Notice>}
      {!error && !loaded && <Loading text="Loading budgets…" />}

      {ready && expenses.data && budget.data && (
        <>
          <AnimatePresence initial={false}>
            {editing && (
              <motion.div
                key="form"
                className="overflow-hidden"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={snappy}
              >
                <BudgetForm
                  plan={budget.data.plan}
                  usedCategories={[...new Set(expenses.data.spending.map((e) => canonicalCategory(e.category)))]}
                  onSaved={(plan) => {
                    budget.setData({ plan });
                    setEditing(false);
                  }}
                  onOutdated={budget.reload}
                  onCancel={() => setEditing(false)}
                />
              </motion.div>
            )}
          </AnimatePresence>
          <MonthView
            expenses={expenses.data.spending}
            plan={budget.data.plan}
            month={month ?? todayLocal().slice(0, 7)}
            onMonth={setMonth}
          />
        </>
      )}
    </Page>
  );
}

function MonthView({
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
  const limited = s.categories.filter((c) => c.limit !== null);
  const unlimited = s.categories.filter((c) => c.limit === null);
  const unbudgeted = s.income !== null && s.budgeted !== null ? s.income - s.budgeted : null;

  const stats = [
    { name: "Income", value: s.income === null ? "Not set" : short(s.income) },
    { name: "Spent", value: short(s.spent) },
    s.left !== null && s.left < 0
      ? { name: "Overspent", value: short(-s.left), alert: true }
      : { name: "Left from income", value: s.left === null ? "—" : short(s.left) },
    { name: "Total budget", value: s.budgeted === null ? "Not set" : short(s.budgeted) },
  ];

  return (
    <div className="space-y-6">
      <MonthSwitch month={month} onChange={onMonth} />

      <dl className="grid grid-cols-2 gap-x-4 gap-y-6 rounded-3xl bg-ink p-6 text-canvas sm:p-7 md:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.name}>
            <dt className="opacity-75">{stat.name}</dt>
            <dd className="mt-1">
              <RollingNumber text={stat.value} fit={36} max={1.875} className={`font-bold ${stat.alert ? "text-sun dark:text-[#b3310f]" : ""}`} />
            </dd>
          </div>
        ))}
      </dl>

      {unbudgeted !== null && unbudgeted < 0 && (
        <Notice>Your budgets add up to {short(-unbudgeted)} more than your income.</Notice>
      )}

      {limited.length > 0 && (
        <div className={card}>
          <h3 className={`${heading} mb-6`}>Your limits</h3>
          <ul className="space-y-6">
            {limited.map((c) => (
              <motion.li key={c.category} layout transition={fluid}>
                <BudgetBar label={c.category} spent={c.spent} limit={c.limit!} format={short} />
              </motion.li>
            ))}
          </ul>
        </div>
      )}

      {unlimited.length > 0 && (
        <div className={card}>
          <h3 className={`${heading} mb-4`}>Spending without a budget</h3>
          <ul className="divide-y divide-line">
            {unlimited.map((c) => (
              <li key={c.category} className="flex items-center gap-3 py-3">
                <span className="h-5 w-1.5 rounded-full" style={{ backgroundColor: categoryColor(c.category) }} />
                <span className="mr-auto text-body">{c.category}</span>
                <span className="font-semibold text-ink">{short(c.spent)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {s.categories.length === 0 && (
        <Notice tone="info">Nothing here yet. Set budgets above, or add expenses on the dashboard.</Notice>
      )}
    </div>
  );
}
