"use client";

import { useState } from "react";
import { CATEGORIES } from "@/lib/categories";
import { useMoney } from "../hooks/useAccount";
import { isOutdated, messageOf, request } from "@/lib/client";
import type { BudgetPlan } from "@/lib/types";
import Notice from "./Notice";
import { card, input, label, primary, secondary } from "./styles";

export default function BudgetForm({
  plan,
  usedCategories,
  onSaved,
  onOutdated,
  onCancel,
}: {
  plan: BudgetPlan;
  usedCategories: string[];
  onSaved: (plan: BudgetPlan) => void;
  onOutdated: () => void;
  onCancel?: () => void;
}) {
  const { currency } = useMoney();
  const [income, setIncome] = useState(plan.monthlyIncome?.toString() ?? "");
  const [limits, setLimits] = useState<Record<string, string>>(() =>
    Object.fromEntries(plan.limits.map((l) => [l.category, String(l.amount)]))
  );
  // The plan on the page reloads after a conflict, but this form still holds the old values.
  const [version] = useState(plan.version);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const categories = [...new Set([...CATEGORIES, ...plan.limits.map((l) => l.category), ...usedCategories])];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const { plan: saved } = await request<{ plan: BudgetPlan }>("/api/budget", "PUT", {
        monthlyIncome: income ? Number(income) : null,
        limits: categories
          .filter((c) => limits[c])
          .map((category) => ({ category, amount: Number(limits[category]) })),
        version,
      });
      onSaved(saved);
    } catch (err) {
      setError(messageOf(err));
      if (isOutdated(err)) onOutdated();
      setSaving(false);
    }
  }

  const money = { type: "number", inputMode: "decimal", min: "0.01", step: "0.01" } as const;

  return (
    <form onSubmit={submit} className={`${card} space-y-6`}>
      <div className="max-w-xs">
        <label htmlFor="income" className={label}>
          Monthly income ({currency})
        </label>
        <input id="income" {...money} className={input} value={income} onChange={(e) => setIncome(e.target.value)} />
      </div>

      <fieldset>
        <legend className="mb-1 text-lg font-semibold text-ink">Monthly budget for each category ({currency})</legend>
        <p className="mb-5 text-muted">
          Leave a category empty if you don&apos;t want a budget for it. These amounts apply to every month.
        </p>
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
          {categories.map((c) => (
            <div key={c}>
              <label htmlFor={`limit-${c}`} className={label}>
                {c}
              </label>
              <input
                id={`limit-${c}`}
                {...money}
                className={input}
                value={limits[c] ?? ""}
                onChange={(e) => setLimits({ ...limits, [c]: e.target.value })}
              />
            </div>
          ))}
        </div>
      </fieldset>

      {error && <Notice>{error}</Notice>}

      <div className="flex gap-3">
        <button type="submit" disabled={saving} className={primary}>
          {saving ? "Saving…" : "Save Budgets"}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className={secondary}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
