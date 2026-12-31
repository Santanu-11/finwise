import { canonicalCategory } from "./categories";
import { isRealDate } from "./dates";
import { DEFAULT_CURRENCY, isCurrency, roundMoney, type Currency } from "./currency";
import type { ExpenseInput } from "./types";

export type DateOrder = "DMY" | "MDY";

export type CsvPreview = {
  rows: ExpenseInput[];
  /** Rows that can't be imported, with their line in the spreadsheet. */
  problems: { line: number; reason: string }[];
  dateOrder: DateOrder;
  /** True when dates like 03/04/2026 could be read either way. */
  ambiguousDates: boolean;
  /** Rows without any date, which will get today's. */
  undated: number;
  /** Notes of rows without a category, to ask for suggestions. */
  uncategorized: string[];
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const NUMERIC_DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?:[ T,].*)?$/;

// Signs that are safe to drop, because they agree with the row's currency.
const SIGNS: Partial<Record<Currency, string>> = {
  INR: "₹|rs\\.?",
  USD: "us\\$|\\$",
  EUR: "€",
  GBP: "£",
  JPY: "¥",
};

/**
 * Reads "15,000", "1,50,000.50", "₹ 250" and "Rs. 99/-". Returns null for
 * anything unclear, including a sign of another currency.
 */
export function parseAmount(value: string, currency: Currency = DEFAULT_CURRENCY) {
  const sign = `(?:${currency}${SIGNS[currency] ? `|${SIGNS[currency]}` : ""})`;
  const cleaned = value
    .trim()
    .replace(new RegExp(`^${sign}\\s*`, "i"), "")
    .replace(new RegExp(`\\s*(?:/-|${sign})$`, "i"), "");
  // Commas may only separate groups of 2 or 3 digits, so "12,5" is not read as 125.
  if (!/^(?:\d+|\d{1,3}(?:,\d{2,3})*,\d{3})(?:\.\d+)?$/.test(cleaned)) return null;
  return roundMoney(Number(cleaned.replace(/,/g, "")));
}

const iso = (y: string | number, m: number, d: string | number) => {
  const year = String(y).length === 2 ? `20${y}` : String(y);
  const date = `${year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return isRealDate(date) ? date : null;
};

export function parseDate(value: string, order: DateOrder) {
  const text = value.trim();

  const yearFirst = /^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})(?:[ T].*)?$/.exec(text);
  if (yearFirst) return iso(yearFirst[1], Number(yearFirst[2]), yearFirst[3]);

  const numeric = NUMERIC_DATE.exec(text);
  if (numeric) {
    const [, a, b, y] = numeric;
    return order === "DMY" ? iso(y, Number(b), a) : iso(y, Number(a), b);
  }

  const named = /^(\d{1,2})[ -]([a-z]{3,9})\.?,?[ -](\d{4}|\d{2})$/i.exec(text);
  if (named) return iso(named[3], MONTHS.indexOf(named[2].slice(0, 3).toLowerCase()) + 1, named[1]);

  const monthFirst = /^([a-z]{3,9})\.? (\d{1,2}),? (\d{4})$/i.exec(text);
  if (monthFirst) return iso(monthFirst[3], MONTHS.indexOf(monthFirst[1].slice(0, 3).toLowerCase()) + 1, monthFirst[2]);

  return null;
}

/** Any day above 12 settles the order for the whole file. Otherwise the day comes first, as in India. */
function detectOrder(dates: string[]) {
  let dayFirst = false;
  let monthFirst = false;
  let numeric = false;
  for (const d of dates) {
    const m = NUMERIC_DATE.exec(d.trim());
    if (!m) continue;
    numeric = true;
    if (Number(m[1]) > 12) dayFirst = true;
    if (Number(m[2]) > 12) monthFirst = true;
  }
  const order: DateOrder = monthFirst && !dayFirst ? "MDY" : "DMY";
  return { order, ambiguous: numeric && dayFirst === monthFirst };
}

/** Turns raw CSV records into expenses, and explains every row it has to leave out. */
export function readExpenses(
  records: Record<string, string | undefined>[],
  home: Currency = DEFAULT_CURRENCY,
  forcedOrder?: DateOrder,
  /** Note -> category, for rows without one. */
  suggested: Map<string, string> = new Map()
): CsvPreview {
  const table = records.map((r) => {
    const row: Record<string, string> = {};
    for (const [key, value] of Object.entries(r)) {
      if (typeof value === "string") row[key.trim().toLowerCase()] = value.trim();
    }
    return row;
  });

  const detected = detectOrder(table.map((r) => r.date ?? ""));
  const dateOrder = forcedOrder ?? detected.order;
  const rows: ExpenseInput[] = [];
  const problems: CsvPreview["problems"] = [];
  const uncategorized: string[] = [];
  let undated = 0;

  table.forEach((r, i) => {
    const line = i + 2; // line 1 holds the column names
    if (Object.values(r).every((v) => !v)) return;
    const problem = (reason: string) => problems.push({ line, reason });

    const currency = (r.currency || home).toUpperCase();
    if (!isCurrency(currency)) return problem(`the currency "${r.currency}" isn't supported`);

    if (!r.amount) return problem("the amount is missing");
    const amount = parseAmount(r.amount, currency);
    if (amount === null) return problem(`the amount "${r.amount}" isn't a positive number in ${currency}`);
    if (amount <= 0) return problem("the amount must be more than 0");
    if (amount > 1_000_000_000_000) return problem("the amount is too large");

    const date = r.date ? parseDate(r.date, dateOrder) : undefined;
    if (date === null) return problem(`the date "${r.date}" isn't valid`);

    // Banks have their own names for this column.
    // Our own download puts a mark in front of notes that Excel would run as a formula.
    const note = (r.note || r.narration || r.description || r.particulars || "").replace(/^'(?=[=+\-@])/, "");
    const category = canonicalCategory(r.category || suggested.get(note) || "Other");
    if (category.length < 2 || category.length > 40) return problem("the category must be 2 to 40 characters");
    if (note.length > 500) return problem("the note is longer than 500 characters");

    if (!date) undated += 1;
    if (!r.category && note) uncategorized.push(note);
    rows.push({ category, amount, note, date, ...(currency === home ? {} : { currency }) });
  });

  return { rows, problems, dateOrder, ambiguousDates: detected.ambiguous, undated, uncategorized };
}
