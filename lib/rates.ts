import { z } from "zod";
import type { Currency } from "./currency";
import { addDays } from "./dates";

const responseSchema = z.array(z.object({ date: z.string(), rate: z.number().positive() }));
export type DailyRate = z.infer<typeof responseSchema>[number];

/**
 * Daily rates between two dates from Frankfurter, a free service that collects
 * central bank rates. Returns an empty list when it can't be reached.
 */
export async function fetchRates(from: Currency, to: Currency, start: string, end: string): Promise<DailyRate[]> {
  const today = new Date().toISOString().slice(0, 10);
  const last = end < today ? end : today;
  // Start early: banks publish nothing on weekends and holidays.
  const first = addDays(start < last ? start : last, -10);
  const base = process.env.RATES_API_URL || "https://api.frankfurter.dev";
  try {
    const res = await fetch(`${base}/v2/rates?base=${from}&quotes=${to}&from=${first}&to=${last}`, {
      signal: AbortSignal.timeout(8_000),
      next: { revalidate: 3600 },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return responseSchema.parse(await res.json()).sort((a, b) => a.date.localeCompare(b.date));
  } catch (err) {
    console.error(`No exchange rate for ${from}→${to}:`, err instanceof Error ? err.message : err);
    return [];
  }
}

/** The latest rate on or before `date`. */
export function rateOn(rates: DailyRate[], date: string): DailyRate | null {
  return rates.findLast((r) => r.date <= date) ?? rates[0] ?? null;
}
