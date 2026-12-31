import { eq, sql } from "drizzle-orm";
import { expenses, type StoredExpense } from "@/db/schema";
import { rateToHome, roundMoney, toHome, type Currency, type MoneyView } from "./currency";
import { db } from "./db";
import { fetchRates, rateOn, type DailyRate } from "./rates";
import type { Expense, SpendingTotal } from "./types";
import { MAX_AMOUNT, type ParsedExpense } from "./validation";

/** Turns a saved expense into what the user should see today. */
export function presentExpense(row: StoredExpense, view: MoneyView): Expense {
  const savedIn = row.currency as Currency;
  const paid = row.original
    ? { ...row.original, currency: row.original.currency as Currency }
    : { amount: row.amount, currency: savedIn, rate: 1 };
  const base = { id: row.id, version: row.version, category: row.category, note: row.note, date: row.date };

  // Paid in what is now the home currency, so no conversion is involved at all.
  if (paid.currency === view.currency) return { ...base, amount: paid.amount };
  return {
    ...base,
    amount: toHome(row.amount, savedIn, view),
    source: { ...paid, rate: paid.rate * rateToHome(savedIn, view) },
  };
}

/**
 * The totals of every month and category, added up by the database. Gives the
 * same amounts as presentExpense, without loading a single expense.
 */
export async function spendingTotals(userId: string, view: MoneyView): Promise<SpendingTotal[]> {
  const { currency, amount, original } = expenses;
  const rates = Object.entries(view.conversions).map(([from, rate]) => sql`when ${from} then ${String(rate)}::numeric`);
  const home = sql`case
    when ${original}->>'currency' = ${view.currency} then (${original}->>'amount')::numeric
    when ${currency} = ${view.currency} then ${amount}
    ${rates.length ? sql`else round(${amount} * case ${currency} ${sql.join(rates, sql` `)} end, 2)` : sql``}
  end`;
  const rows = await db()
    .select({
      month: sql<string>`to_char(${expenses.date}, 'YYYY-MM')`,
      category: expenses.category,
      amount: sql<number>`coalesce(sum(${home}), 0)::float`,
      count: sql<number>`count(*)::int`,
      unknown: sql<number>`count(*) filter (where (${home}) is null)::int`,
    })
    .from(expenses)
    .where(eq(expenses.userId, userId))
    .groupBy(sql`1, 2`)
    .orderBy(sql`1 desc, 2`);
  if (rows.some((r) => r.unknown > 0)) throw new Error(`No saved rate to ${view.currency}`);
  return rows.map(({ month, category, amount, count }) => ({ date: `${month}-01`, category, amount, count }));
}

/** Thrown with a message for the user when a foreign amount can't be converted. */
export class ConversionError extends Error {}

/** Prepares expenses for saving, and looks up the exchange rates that are missing. */
export async function toStoredExpenses(rows: ParsedExpense[], home: Currency) {
  const today = new Date().toISOString().slice(0, 10);

  const missing = new Map<Currency, string[]>();
  for (const r of rows) {
    if (!r.currency || r.currency === home || r.rate) continue;
    missing.set(r.currency, [...(missing.get(r.currency) ?? []), r.date ?? today]);
  }
  const rates = new Map<Currency, DailyRate[]>();
  await Promise.all(
    [...missing].map(async ([currency, dates]) => {
      dates.sort();
      rates.set(currency, await fetchRates(currency, home, dates[0], dates[dates.length - 1]));
    })
  );

  return rows.map(({ category, amount, note, currency, date = today, rate }) => {
    const base = { category, note: note ?? "", date, currency: home };
    if (!currency || currency === home) return { ...base, amount, original: null };
    const used = rate ?? rateOn(rates.get(currency) ?? [], date)?.rate;
    if (!used) {
      throw new ConversionError(`We couldn't get the exchange rate from ${currency} to ${home}. Enter it yourself or try again later.`);
    }
    const converted = roundMoney(amount * used);
    if (converted > MAX_AMOUNT) throw new ConversionError(`The amount is too large in ${home}. Check the exchange rate.`);
    return { ...base, amount: converted, original: { amount, currency, rate: used } };
  });
}
