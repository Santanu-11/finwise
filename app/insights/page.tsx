"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import Notice from "../components/Notice";
import Page, { Loading } from "../components/Page";
import { card, heading, input, primary, secondary, textLink } from "../components/styles";
import Thinking from "../components/Thinking";
import { useApi } from "../hooks/useApi";
import { useSignedIn } from "../hooks/useAccount";
import { messageOf, request } from "@/lib/client";
import { monthKey, monthLabel, todayLocal } from "@/lib/dates";
import { exportInsightsPdf } from "@/lib/exportPdf";
import { fluid } from "@/lib/motion";
import type { AnalysisResult, BudgetPlan, SpendingTotal } from "@/lib/types";

type Analysis = { analysis: AnalysisResult; month: string };

const LISTS: { key: Exclude<keyof AnalysisResult, "summary">; title: string }[] = [
  { key: "observations", title: "Observations" },
  { key: "savingsSuggestions", title: "Savings Suggestions" },
  { key: "budgetAdvice", title: "Budget Advice" },
];

export default function InsightsPage() {
  const { signedIn } = useSignedIn();
  const { data, error: loadError } = useApi<{ spending: SpendingTotal[] }>("/api/spending", signedIn);
  const budget = useApi<{ plan: BudgetPlan }>("/api/budget", signedIn);
  const [picked, setPicked] = useState<string | null>(null);
  const [ai, setAi] = useState<Analysis | null>(null);
  const [busy, setBusy] = useState<"analyze" | "pdf" | null>(null);
  const [error, setError] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  const months = [...new Set((data?.spending ?? []).map((e) => monthKey(e.date)))].sort().reverse();
  // This month if it has expenses, otherwise the latest month before it.
  const thisMonth = todayLocal().slice(0, 7);
  const month = picked ?? months.find((m) => m <= thisMonth) ?? months[0];
  const plan = budget.data?.plan;
  const missing = plan && [plan.monthlyIncome === null && "income", plan.limits.length === 0 && "budgets"].filter(Boolean);

  async function run(kind: "analyze" | "pdf", task: () => Promise<void>) {
    setBusy(kind);
    setError("");
    try {
      await task();
    } catch (err) {
      setError(kind === "pdf" ? "The PDF couldn't be created. Please try again." : messageOf(err));
    } finally {
      setBusy(null);
    }
  }

  const analyze = () =>
    run("analyze", async () => {
      setAi(null);
      setAi(await request<Analysis>("/api/ai-analysis", "POST", { month }));
    });

  const exportPdf = () =>
    run("pdf", async () => {
      if (ref.current && ai) await exportInsightsPdf(ref.current, ai.month);
    });

  return (
    <Page
      title="AI Insights"
      intro="Advice on one month, based on your spending, income, budgets and savings goals."
      actions={
        month && (
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <select
              aria-label="Month to analyze"
              value={month}
              disabled={busy !== null}
              onChange={(e) => {
                setPicked(e.target.value);
                setAi(null);
                setError("");
              }}
              className={`${input} w-auto! rounded-full!`}
            >
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                </option>
              ))}
            </select>
            <button onClick={analyze} disabled={busy !== null} className={primary}>
              {busy === "analyze" ? "Analyzing…" : "Analyze My Spending"}
            </button>
            {ai && (
              <button onClick={exportPdf} disabled={busy !== null} className={secondary}>
                {busy === "pdf" ? "Exporting…" : "Export PDF"}
              </button>
            )}
          </div>
        )
      }
    >
      {(loadError || error) && <Notice>{loadError || error}</Notice>}
      {!data && !loadError && <Loading text="Loading your expenses…" />}

      {month && missing && missing.length > 0 && (
        <Notice tone="info">
          Add your {missing.join(" and ")} on the{" "}
          <Link href="/budgets" className={textLink}>
            Budgets page
          </Link>{" "}
          to get more specific advice.
        </Notice>
      )}

      {data && data.spending.length === 0 && (
        <div className={`${card} py-14! text-center`}>
          <p className="wide text-2xl font-bold text-ink">No expenses yet</p>
          <p className="mb-6 mt-1 text-lg text-muted">Add some on the dashboard, and the AI has something to work with.</p>
          <Link href="/dashboard" className={primary}>
            Go to Dashboard
          </Link>
        </div>
      )}

      {month && busy === "analyze" && <Thinking text={`Reading your totals for ${monthLabel(month)}. This can take up to a minute.`} />}
      {month && !ai && busy !== "analyze" && (
        <div className={`${card} py-14! text-center`}>
          <p className="wide text-2xl font-bold text-ink">What stands out in {monthLabel(month)}?</p>
          <p className="mx-auto mt-2 max-w-lg text-lg text-muted">
            The AI only sees totals, your largest amounts, budgets and goals. Your notes and your name stay here.
          </p>
        </div>
      )}

      {ai && (
        <div ref={ref} className="grid items-start gap-6 md:grid-cols-2 lg:grid-cols-3">
          <motion.div className={`${card} col-span-full`} initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={fluid}>
            <h2 className={`${heading} mb-3`}>Summary</h2>
            <p className="max-w-3xl whitespace-pre-wrap text-xl leading-relaxed text-ink">{ai.analysis.summary}</p>
          </motion.div>
          {LISTS.filter(({ key }) => ai.analysis[key].length > 0).map(({ key, title }, i) => (
            <motion.div
              key={key}
              className={card}
              initial={{ opacity: 0, y: 60 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...fluid, delay: 0.15 * (i + 1) }}
            >
              <h2 className={`${heading} mb-3`}>{title}</h2>
              <ul className="ml-5 list-disc space-y-2 leading-relaxed text-body marker:text-action">
                {ai.analysis[key].map((x, j) => (
                  <motion.li key={j} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ ...fluid, delay: 0.15 * (i + 1) + 0.08 * j }}>
                    {x}
                  </motion.li>
                ))}
              </ul>
            </motion.div>
          ))}
        </div>
      )}
    </Page>
  );
}
