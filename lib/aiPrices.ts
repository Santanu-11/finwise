import type { Usage } from "./agent/types";

/** US dollars per million tokens, from https://ai.google.dev/gemini-api/docs/pricing. Checked on 27 December 2026. */
const PRICES: { model: string; from: string; input: number; output: number }[] = [
  { model: "gemini-3.8-flash", from: "2027-01-01", input: 1.5, output: 7.5 },
  { model: "gemini-3.8-flash", from: "2026-01-01", input: 0.75, output: 3.75 },
  { model: "gemini-3.5-flash-lite", from: "2026-01-01", input: 0.3, output: 2.5 },
];

/** What these tokens cost at the normal price, or null for a model that isn't in the list. */
export function costOf(model: string, usage: Usage, day: string) {
  const price = PRICES.find((p) => p.model === model && p.from <= day);
  return price ? (usage.input * price.input + usage.output * price.output) / 1e6 : null;
}
