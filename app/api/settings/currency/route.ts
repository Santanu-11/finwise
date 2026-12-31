import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { users } from "@/db/schema";
import { fail, withUser } from "@/lib/api";
import { switchCurrency } from "@/lib/currency";
import { db } from "@/lib/db";
import { currencyChangeSchema, firstIssue } from "@/lib/validation";

export const PUT = withUser(async (req, user) => {
  const parsed = currencyChangeSchema.safeParse(await req.json());
  if (!parsed.success) return fail(400, firstIssue(parsed.error));
  if (user.isDemo) return fail(403, "The demo account is shared, so its settings can't be changed");
  const { currency, rate } = parsed.data;
  if (currency === user.money.currency) return NextResponse.json({ currency });

  // Checking the old currency makes sure two changes at once can't mix up their rates.
  const changed = await db()
    .update(users)
    .set(switchCurrency(user.money, currency, rate))
    .where(and(eq(users.id, user.id), eq(users.currency, user.money.currency)))
    .returning({ id: users.id });
  if (changed.length === 0) return fail(409, "Your currency was changed somewhere else. Reload the page and try again.");
  return NextResponse.json({ currency });
});
