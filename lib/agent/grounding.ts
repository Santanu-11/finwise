import { CURRENCY_CODES } from "../currency";

const UNITS: Record<string, number> = { k: 1e3, l: 1e5, lakh: 1e5, lakhs: 1e5, lac: 1e5, cr: 1e7, crore: 1e7, crores: 1e7, m: 1e6, million: 1e6 };
const DIGITS = `(\\d[\\d,]*(?:\\.\\d+)?)(?:\\s?(${Object.keys(UNITS).sort((a, b) => b.length - a.length).join("|")})\\b)?`;
const AMOUNT = new RegExp(`(?:[₹$€£¥₩฿]|\\bRs\\.?|\\b(?:${CURRENCY_CODES.join("|")})\\b)\\s?${DIGITS}`, "gi");
const NUMBER = new RegExp(DIGITS, "gi");

/** Hindi digits become 0 to 9. */
export const plainDigits = (text: string) => text.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));

const read = (pattern: RegExp, text: string) =>
  [...plainDigits(text).matchAll(pattern)].map(([written, digits, unit]) => {
    const scale = unit ? UNITS[unit.toLowerCase()] : 1;
    const decimals = digits.split(".")[1]?.length ?? 0;
    return { written: written.trim(), value: Number(digits.replaceAll(",", "")) * scale, tolerance: (scale / 10 ** decimals) * 0.5 + 1e-6 };
  });

/** Amounts written with a currency, and how far off a rounded one may be. */
export const amountsIn = (text: string) => read(AMOUNT, text);
/** Every number in a text, also without a currency. */
export const numbersInText = (text: string) => read(NUMBER, text);

function numbersIn(value: unknown): number[] {
  if (typeof value === "number") return [Math.abs(value)];
  if (typeof value === "string") return amountsIn(value).map((a) => a.value);
  return value && typeof value === "object" ? Object.values(value).flatMap(numbersIn) : [];
}

/**
 * Amounts in an answer that appear in none of its sources. The model is told to
 * copy figures, not to calculate, so such an amount was made up or worked out
 * without a check. This is plain code: a second model could be wrong as well.
 */
export function unsupportedAmounts(answer: string, sources: unknown[]) {
  const known = sources.flatMap(numbersIn);
  const missing = amountsIn(answer).filter((a) => !known.some((n) => Math.abs(n - a.value) <= a.tolerance));
  return [...new Set(missing.map((a) => a.written))];
}

const NUMBER_WORDS =
  /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|lakh|half|double|dozen|paanch|panch|bees|pachas|pachaas|sau|hazaar|hazar)\b|सौ|हज़ार|हजार|लाख|पचास|बीस|दस|पाँच|पांच|दोगुना/i;

/**
 * Whether the amount of a change comes from the user, or from something they
 * could refer to: a figure that was looked up, or one worked out from what they
 * said, as in “raise it by 500” or “by 10%”. A model asked to add “yesterday's
 * dinner” likes to fill in a price. Telling it not to wasn't enough.
 */
export function isNamedAmount(amount: number, said: string[], seen: unknown[]) {
  const target = Math.abs(amount);
  const near = (n: number) => Math.abs(Math.abs(n) - target) < 0.01;
  const own = said.flatMap(numbersInText).map((n) => n.value);
  const known = [...own, ...seen.flatMap(numbersIn)];
  if (known.some(near) || said.some((text) => NUMBER_WORDS.test(text))) return true;
  return own.some((a) => known.some((b) => [a + b, b - a, a * b, b / a, (b * a) / 100, b + (b * a) / 100, b - (b * a) / 100].some(near)));
}
