import { and, asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { goals, type StoredGoal } from "@/db/schema";
import { changedElsewhere, fail, isId } from "./api";
import { toHome, type MoneyView } from "./currency";
import { db } from "./db";
import type { Goal } from "./types";

export const presentGoal = (row: StoredGoal, view: MoneyView): Goal => ({
  id: row.id,
  name: row.name,
  target: toHome(row.target, row.currency, view),
  saved: toHome(row.saved, row.currency, view),
  targetDate: row.targetDate,
  version: row.version,
});

export async function getGoals(userId: string, view: MoneyView) {
  const rows = await db().select().from(goals).where(eq(goals.userId, userId)).orderBy(asc(goals.createdAt), asc(goals.id));
  return rows.map((r) => presentGoal(r, view));
}

type Change = Partial<Pick<Goal, "name" | "target" | "saved" | "targetDate">>;

/**
 * Changes one goal and saves it in today's home currency. `change` gets the
 * current goal, and returns the new values or a message saying why not. If
 * somebody else saved in between, it runs again on the new values.
 *
 * With `version`, a goal that was changed since then is left alone. With
 * `request`, sending the same payment twice only counts once.
 */
export async function updateGoal(
  id: string,
  user: { id: string; money: MoneyView },
  change: (goal: Goal) => Change | string,
  { version, request }: { version?: number; request?: string } = {}
) {
  for (let attempt = 0; attempt < 5 && isId(id); attempt++) {
    const [row] = await db().select().from(goals).where(and(eq(goals.id, id), eq(goals.userId, user.id)));
    if (!row) break;
    const goal = presentGoal(row, user.money);
    if (request && row.lastRequest === request) return NextResponse.json({ goal });
    if (version !== undefined && version !== row.version) return changedElsewhere("goal");
    const next = change(goal);
    if (typeof next === "string") return fail(400, next);
    const [saved] = await db()
      .update(goals)
      .set({ target: goal.target, saved: goal.saved, currency: user.money.currency, version: row.version + 1, ...(request ? { lastRequest: request } : {}), ...next })
      .where(and(eq(goals.id, id), eq(goals.version, row.version)))
      .returning();
    if (saved) return NextResponse.json({ goal: presentGoal(saved, user.money) });
  }
  return fail(404, "This goal no longer exists");
}
