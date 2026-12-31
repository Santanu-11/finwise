export const CURRENCIES = {
  INR: "Indian rupee",
  USD: "US dollar",
  EUR: "Euro",
  GBP: "British pound",
  AED: "UAE dirham",
  AUD: "Australian dollar",
  CAD: "Canadian dollar",
  CHF: "Swiss franc",
  CNY: "Chinese yuan",
  HKD: "Hong Kong dollar",
  IDR: "Indonesian rupiah",
  JPY: "Japanese yen",
  KRW: "South Korean won",
  LKR: "Sri Lankan rupee",
  MYR: "Malaysian ringgit",
  NPR: "Nepalese rupee",
  NZD: "New Zealand dollar",
  QAR: "Qatari riyal",
  SAR: "Saudi riyal",
  SEK: "Swedish krona",
  SGD: "Singapore dollar",
  THB: "Thai baht",
  ZAR: "South African rand",
} as const;

export type Currency = keyof typeof CURRENCIES;
export const CURRENCY_CODES = Object.keys(CURRENCIES) as Currency[];
export const DEFAULT_CURRENCY: Currency = "INR";

export const isCurrency = (value: string): value is Currency => Object.hasOwn(CURRENCIES, value);

/**
 * How a user sees money.
 *
 * Saved amounts are never rewritten when the home currency changes. Each one
 * remembers the currency it was saved in, and `conversions` says what one unit
 * of an earlier home currency is worth now. Changing the currency is therefore
 * a single safe update, and switching back restores the exact old amounts.
 */
export type MoneyView = { currency: Currency; conversions: Record<string, number> };

/** Adds and converts amounts without leftovers such as 0.30000000000000004. */
export const roundMoney = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function rateToHome(from: string, view: MoneyView) {
  if (from === view.currency) return 1;
  const rate = view.conversions[from];
  if (!rate) throw new Error(`No saved rate from ${from} to ${view.currency}`);
  return rate;
}

export const toHome = (amount: number, from: string, view: MoneyView) =>
  from === view.currency ? amount : roundMoney(amount * rateToHome(from, view));

/** `rate` is what one unit of the current home currency is worth in the new one. */
export function switchCurrency(view: MoneyView, to: Currency, rate: number): MoneyView {
  const conversions: MoneyView["conversions"] = { [view.currency]: rate };
  for (const [from, old] of Object.entries(view.conversions)) conversions[from] = old * rate;
  delete conversions[to];
  return { currency: to, conversions };
}

const formats = new Map<string, Intl.NumberFormat>();
function format(n: number, currency: string, short: boolean) {
  const whole = short && Number.isInteger(n);
  const key = `${currency}${whole}`;
  let f = formats.get(key);
  if (!f) {
    f = new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
      style: "currency",
      currency,
      ...(whole ? { maximumFractionDigits: 0 } : {}),
    });
    formats.set(key, f);
  }
  return f.format(n);
}

export const formatMoney = (n: number, currency: string) => format(n, currency, false);
/** Leaves out the decimals when there are none: ₹15,000 but ₹17,400.50. */
export const formatShort = (n: number, currency: string) => format(n, currency, true);

/** For tight places: ₹37.2K, ₹1.5L. */
export function formatCompact(n: number, currency: string) {
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    notation: "compact",
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(n);
}
