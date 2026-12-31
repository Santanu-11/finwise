import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { expenses } from "@/db/schema";
import { changedElsewhere, fail, isId, withUser } from "@/lib/api";
import { db } from "@/lib/db";
import { ConversionError, presentExpense, toStoredExpenses } from "@/lib/expenses";
import { expenseSchema, firstIssue, versionSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

const missing = () => fail(404, "This expense no longer exists");

export const PATCH = withUser<Context>(async (req, user, { params }) => {
  const { id } = await params;
  if (!isId(id)) return missing();
  const parsed = expenseSchema.extend(versionSchema.shape).safeParse(await req.json());
  if (!parsed.success) return fail(400, firstIssue(parsed.error));
  const { version } = parsed.data;
  const mine = and(eq(expenses.id, id), eq(expenses.userId, user.id));
  try {
    const [stored] = await toStoredExpenses([parsed.data], user.money.currency);
    const [row] = await db()
      .update(expenses)
      .set({ ...stored, version: sql`${expenses.version} + 1` })
      .where(and(mine, version === undefined ? undefined : eq(expenses.version, version)))
      .returning();
    if (row) return NextResponse.json({ expense: presentExpense(row, user.money) });
    return (await db().$count(expenses, mine)) ? changedElsewhere("expense") : missing();
  } catch (err) {
    if (err instanceof ConversionError) return fail(422, err.message);
    throw err;
  }
});

export const DELETE = withUser<Context>(async (_req, user, { params }) => {
  const { id } = await params;
  if (!isId(id)) return missing();
  await db().delete(expenses).where(and(eq(expenses.id, id), eq(expenses.userId, user.id)));
  return NextResponse.json({ ok: true });
});
