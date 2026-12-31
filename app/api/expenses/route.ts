import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { expenses } from "@/db/schema";
import { fail, idFor, withUser } from "@/lib/api";
import { db } from "@/lib/db";
import { ConversionError, presentExpense, toStoredExpenses } from "@/lib/expenses";
import { expenseSchema, firstIssue, requestSchema } from "@/lib/validation";

const limitSchema = z.coerce.number().int().min(1).max(100_000).default(50);

/** The latest expenses. `more` says whether there are older ones. */
export const GET = withUser(async (req, user) => {
  const limit = limitSchema.safeParse(req.nextUrl.searchParams.get("limit") ?? undefined);
  if (!limit.success) return fail(400, "The limit has to be a number from 1 to 1,00,000");
  const rows = await db()
    .select()
    .from(expenses)
    .where(eq(expenses.userId, user.id))
    .orderBy(desc(expenses.date), desc(expenses.createdAt), desc(expenses.id))
    .limit(limit.data + 1);
  return NextResponse.json({ expenses: rows.slice(0, limit.data).map((r) => presentExpense(r, user.money)), more: rows.length > limit.data });
});

export const POST = withUser(async (req, user) => {
  const parsed = expenseSchema.extend(requestSchema.shape).safeParse(await req.json());
  if (!parsed.success) return fail(400, firstIssue(parsed.error));
  try {
    const [stored] = await toStoredExpenses([parsed.data], user.money.currency);
    const id = idFor(user.id, parsed.data.request);
    const [created] = await db().insert(expenses).values({ ...stored, id, userId: user.id }).onConflictDoNothing().returning();
    const [row] = created ? [created] : await db().select().from(expenses).where(and(eq(expenses.id, id), eq(expenses.userId, user.id)));
    if (!row) return fail(409, "This expense was already added and then deleted");
    return NextResponse.json({ expense: presentExpense(row, user.money) }, { status: created ? 201 : 200 });
  } catch (err) {
    if (err instanceof ConversionError) return fail(422, err.message);
    throw err;
  }
});
