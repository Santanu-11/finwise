"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Burst from "../components/Burst";
import Dialog from "../components/Dialog";
import GoalForm from "../components/GoalForm";
import Gullak from "../components/Gullak";
import Notice from "../components/Notice";
import Page, { Loading } from "../components/Page";
import RollingNumber from "../components/RollingNumber";
import { card, input, primary, secondary } from "../components/styles";
import { useMoney, useSignedIn } from "../hooks/useAccount";
import { useApi } from "../hooks/useApi";
import { summarizeMonth } from "@/lib/budget";
import { messageOf, request, requestIds } from "@/lib/client";
import { roundMoney } from "@/lib/currency";
import { formatDate, monthLabel, todayLocal } from "@/lib/dates";
import { goalStatus } from "@/lib/goals";
import { fluid } from "@/lib/motion";
import type { BudgetPlan, Goal, SpendingTotal } from "@/lib/types";

export default function GoalsPage() {
  const { signedIn, settings, error: accountError } = useSignedIn();
  const goals = useApi<{ goals: Goal[] }>("/api/goals", signedIn);
  const expenses = useApi<{ spending: SpendingTotal[] }>("/api/spending", signedIn);
  const budget = useApi<{ plan: BudgetPlan }>("/api/budget", signedIn);
  const [editing, setEditing] = useState<Goal | "new" | null>(null);
  const error = accountError || goals.error || expenses.error || budget.error;
  const ready = settings && goals.data && expenses.data && budget.data;

  return (
    <Page
      title="Savings Goals"
      intro="Fill a gullak for everything you're saving for, and see what to put aside each month."
      actions={
        ready && (
          <button onClick={() => setEditing("new")} className={`${primary} self-start md:self-auto`}>
            Add Goal
          </button>
        )
      }
    >
      {error && <Notice>{error}</Notice>}
      {!ready && !error && <Loading text="Loading your goals…" />}

      {ready && goals.data!.goals.length === 0 && (
        <div className={`${card} flex flex-col items-center py-12! text-center`}>
          <Gullak percent={0} className="h-40" />
          <p className="wide mt-4 text-2xl font-bold text-ink">No goals yet</p>
          <p className="mt-1 text-lg text-muted">Add one, such as an emergency fund, a trip or a new laptop.</p>
        </div>
      )}

      {ready && goals.data!.goals.length > 0 && (
        <>
          <MonthlyNeed goals={goals.data!.goals} expenses={expenses.data!.spending} plan={budget.data!.plan} />
          <ul className="grid gap-6 lg:grid-cols-2">
            <AnimatePresence mode="popLayout">
              {goals.data!.goals.map((g) => (
                <GoalCard key={g.id} goal={g} onChanged={goals.reload} onEdit={() => setEditing(g)} />
              ))}
            </AnimatePresence>
          </ul>
        </>
      )}

      {editing && (
        <Dialog title={editing === "new" ? "Add Goal" : "Edit Goal"} onClose={() => setEditing(null)}>
          <GoalForm
            goal={editing === "new" ? undefined : editing}
            onCancel={() => setEditing(null)}
            onOutdated={goals.reload}
            onSaved={() => {
              setEditing(null);
              goals.reload();
            }}
          />
        </Dialog>
      )}
    </Page>
  );
}

/** Compares what the goals need each month with what is left of the income. */
function MonthlyNeed({ goals, expenses, plan }: { goals: Goal[]; expenses: SpendingTotal[]; plan: BudgetPlan }) {
  const { short } = useMoney();
  const today = todayLocal();
  const need = roundMoney(goals.reduce((sum, g) => sum + (goalStatus(g, today).perMonth ?? 0), 0));
  if (need === 0) return null;
  const month = summarizeMonth(expenses, plan, today.slice(0, 7));

  return (
    <Notice tone="info">
      To reach your dated goals in time, put aside <strong className="text-ink">{short(need)}</strong> a month.{" "}
      {month.left === null
        ? "Add your income on the Budgets page to see if that fits."
        : month.left >= need
          ? `You have ${short(month.left)} of your ${monthLabel(month.month)} income left, so that fits.`
          : month.left > 0
            ? `You only have ${short(month.left)} of your ${monthLabel(month.month)} income left.`
            : `You have nothing left of your ${monthLabel(month.month)} income.`}
    </Notice>
  );
}

function GoalCard({
  goal,
  onChanged,
  onEdit,
  ref,
}: {
  goal: Goal;
  onChanged: () => void;
  onEdit: () => void;
  ref?: React.Ref<HTMLLIElement>;
}) {
  const { short, currency } = useMoney();
  const [amount, setAmount] = useState("");
  const [ids] = useState(requestIds);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [drops, setDrops] = useState(0);
  const status = goalStatus(goal, todayLocal());

  // Celebrate only when the goal is reached now, not every time the page opens.
  const done = status.state === "done";
  const [wasDone, setWasDone] = useState(done);
  const [celebrate, setCelebrate] = useState(false);
  if (done !== wasDone) {
    setWasDone(done);
    setCelebrate(done);
  }

  async function run(task: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await task();
      setAmount("");
      onChanged();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  const move = (sign: 1 | -1) =>
    run(async () => {
      const payment = { amount: sign * Number(amount) };
      await request(`/api/goals/${goal.id}/contributions`, "POST", { ...payment, request: ids.of(payment) });
      ids.done();
      if (sign === 1) setDrops((n) => n + 1);
    });

  return (
    <motion.li
      ref={ref}
      layout
      className={`${card} space-y-5`}
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.85 }}
      transition={fluid}
    >
      <div className="flex items-center gap-5 sm:gap-7">
        <div className="relative shrink-0">
          <Gullak percent={status.percent} drops={drops} className="h-36 sm:h-44" />
          {celebrate && <Burst />}
        </div>
        <div className="min-w-0">
          <h2 className="break-words text-xl font-semibold leading-tight text-ink">{goal.name}</h2>
          <RollingNumber text={`${status.percent}%`} className="wide text-5xl font-bold text-ink" />
          <p className="text-body">
            <strong className="text-ink">{short(goal.saved)}</strong> of {short(goal.target)} saved
          </p>
        </div>
      </div>

      {status.state === "done" && <p className="text-lg font-semibold text-good">Goal reached. Well done!</p>}
      {status.state === "overdue" && (
        <p className="font-semibold text-warn">
          {short(status.remaining)} to go. The date was {formatDate(goal.targetDate!)}.
        </p>
      )}
      {status.state === "active" && (
        <p className="text-body">
          {status.perMonth
            ? `Put aside ${short(status.perMonth)} a month to finish by ${formatDate(goal.targetDate!)}.`
            : `${short(status.remaining)} to go.`}
        </p>
      )}

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          move(1);
        }}
      >
        <input
          aria-label={`Amount for ${goal.name} in ${currency}`}
          placeholder={`Amount (${currency})`}
          type="number"
          inputMode="decimal"
          min="0.01"
          step="0.01"
          required
          className={`${input} w-24! grow`}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <button type="submit" disabled={busy} className={primary}>
          Add
        </button>
        <button
          type="button"
          disabled={busy}
          className={secondary}
          onClick={(e) => {
            if (e.currentTarget.form?.reportValidity()) move(-1);
          }}
        >
          Take out
        </button>
      </form>

      {error && <Notice>{error}</Notice>}

      <div className="flex flex-wrap items-center gap-5">
        {confirming ? (
          <>
            <span className="text-body">Delete this goal?</span>
            <button
              disabled={busy}
              onClick={() => run(() => request(`/api/goals/${goal.id}`, "DELETE"))}
              className="font-semibold text-bad underline-offset-4 hover:underline"
            >
              Yes, delete
            </button>
            <button onClick={() => setConfirming(false)} className="font-semibold text-body underline-offset-4 hover:underline">
              Keep it
            </button>
          </>
        ) : (
          <>
            <button onClick={onEdit} className="font-semibold text-link underline-offset-4 hover:underline">
              Edit
            </button>
            <button onClick={() => setConfirming(true)} className="font-semibold text-bad underline-offset-4 hover:underline">
              Delete
            </button>
          </>
        )}
      </div>
    </motion.li>
  );
}
