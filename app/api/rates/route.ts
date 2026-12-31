import { NextResponse } from "next/server";
import { z } from "zod";
import { fail, withUser } from "@/lib/api";
import { isRealDate } from "@/lib/dates";
import { takeAttempt } from "@/lib/rateLimit";
import { fetchRates, rateOn } from "@/lib/rates";
import { currencySchema, firstIssue } from "@/lib/validation";

const querySchema = z.object({
  from: currencySchema,
  to: currencySchema,
  date: z.string().refine(isRealDate, "Enter a valid date"),
});

/** What one unit of `from` was worth in `to` on a day. */
export const GET = withUser(async (req, user) => {
  const query = querySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!query.success) return fail(400, firstIssue(query.error));
  const { from, to, date } = query.data;
  if (from === to) return NextResponse.json({ rate: 1, date });
  if (!(await takeAttempt("rates", user.id))) return fail(429, "Too many exchange rate lookups. Please try again later.");
  const found = rateOn(await fetchRates(from, to, date, date), date);
  return found ? NextResponse.json({ rate: found.rate, date: found.date }) : fail(502, "We couldn't get this exchange rate. Enter it yourself.");
});
