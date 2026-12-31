import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { goals } from "@/db/schema";
import { fail, idFor, withUser } from "@/lib/api";
import { db } from "@/lib/db";
import { getGoals, presentGoal } from "@/lib/goalStore";
import { firstIssue, newGoalSchema, requestSchema } from "@/lib/validation";

const MAX_GOALS = 30;

export const GET = withUser(async (_req, user) => {
  return NextResponse.json({ goals: await getGoals(user.id, user.money) });
});

export const POST = withUser(async (req, user) => {
  const parsed = newGoalSchema.extend(requestSchema.shape).safeParse(await req.json());
  if (!parsed.success) return fail(400, firstIssue(parsed.error));
  const { request, ...goal } = parsed.data;
  const id = idFor(user.id, request);
  if ((await db().$count(goals, eq(goals.userId, user.id))) >= MAX_GOALS) return fail(400, `You can have up to ${MAX_GOALS} goals`);
  await db()
    .insert(goals)
    .values({ ...goal, id, userId: user.id, currency: user.money.currency })
    .onConflictDoNothing();
  const [row] = await db().select().from(goals).where(and(eq(goals.id, id), eq(goals.userId, user.id)));
  if (!row) return fail(409, "This goal was already added and then deleted");
  return NextResponse.json({ goal: presentGoal(row, user.money) }, { status: 201 });
});
