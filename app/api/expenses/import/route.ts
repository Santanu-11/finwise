import { NextResponse } from "next/server";
import { expenses } from "@/db/schema";
import { fail, idFor, withUser } from "@/lib/api";
import { db } from "@/lib/db";
import { ConversionError, toStoredExpenses } from "@/lib/expenses";
import { expenseSchema, firstIssue, importSchema, type ParsedExpense } from "@/lib/validation";

/** Checks every row before saving any, so a bad row never leaves half a file behind. */
export const POST = withUser(async (req, user) => {
  const body = importSchema.safeParse(await req.json());
  if (!body.success) return fail(400, firstIssue(body.error));

  const rows: ParsedExpense[] = [];
  for (const [i, row] of body.data.rows.entries()) {
    const parsed = expenseSchema.safeParse(row);
    if (!parsed.success) return fail(400, `Expense ${i + 1}: ${firstIssue(parsed.error)}`);
    rows.push(parsed.data);
  }
  try {
    const stored = await toStoredExpenses(rows, user.money.currency);
    await db().insert(expenses).values(stored.map((s, i) => ({ ...s, id: idFor(user.id, body.data.request, i), userId: user.id }))).onConflictDoNothing();
  } catch (err) {
    if (err instanceof ConversionError) return fail(422, err.message);
    throw err;
  }
  return NextResponse.json({ imported: rows.length }, { status: 201 });
});
