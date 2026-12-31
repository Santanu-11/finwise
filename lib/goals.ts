import { roundMoney } from "./currency";
import type { Goal } from "./types";

export type GoalStatus = {
  percent: number;
  remaining: number;
  state: "done" | "overdue" | "active";
  /** What to put aside each month to finish in time. Null without a date. */
  perMonth: number | null;
};

export function goalStatus(goal: Goal, today: string): GoalStatus {
  const remaining = Math.max(0, roundMoney(goal.target - goal.saved));
  // Rounded down, so 99.9% never shows as finished.
  const percent = Math.min(100, Math.floor((goal.saved / goal.target) * 100));
  if (remaining === 0) return { percent, remaining, state: "done", perMonth: null };
  if (!goal.targetDate) return { percent, remaining, state: "active", perMonth: null };
  if (goal.targetDate < today) return { percent, remaining, state: "overdue", perMonth: null };

  const months = (d: string) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7));
  const left = Math.max(1, months(goal.targetDate) - months(today));
  return { percent, remaining, state: "active", perMonth: Math.ceil((remaining / left) * 100) / 100 };
}
