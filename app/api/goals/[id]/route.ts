import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { goals } from "@/db/schema";
import { fail, isId, withUser } from "@/lib/api";
import { db } from "@/lib/db";
import { updateGoal } from "@/lib/goalStore";
import { firstIssue, goalSchema, versionSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export const PATCH = withUser<Context>(async (req, user, { params }) => {
  const parsed = goalSchema.extend(versionSchema.shape).safeParse(await req.json());
  if (!parsed.success) return fail(400, firstIssue(parsed.error));
  const { name, target, targetDate = null, version } = parsed.data;
  return updateGoal((await params).id, user, () => ({ name, target, targetDate }), { version });
});

export const DELETE = withUser<Context>(async (_req, user, { params }) => {
  const { id } = await params;
  if (isId(id)) await db().delete(goals).where(and(eq(goals.id, id), eq(goals.userId, user.id)));
  return NextResponse.json({ ok: true });
});
