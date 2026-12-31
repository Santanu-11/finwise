import type { Case } from "./cases";
import { numbersInText, plainDigits } from "../lib/agent/grounding";
import type { Usage } from "../lib/agent/types";

/** What one question gave. It is saved, so a better scorer can judge old answers without asking again. */
export type Outcome = {
  answer: string;
  calls: { name: string; args: unknown }[];
  changes: unknown[];
  /** Amounts in the answer that are in none of its sources. See lib/agent/grounding.ts. */
  unsupported: string[];
  usage: Usage;
  /** Time spent waiting for the model, without the pauses between calls. */
  ms: number;
};

/** A check is missing when it doesn't apply to the question. */
export type Checks = { tool?: boolean; answer?: boolean; admits?: boolean; changes: boolean; grounded?: boolean };
export type Score = Checks & { passed: boolean; problems: string[] };

/** Straight quotes, normal digits and no bold, so the checks don't trip over spelling. */
const plain = (text: string) => plainDigits(text.replace(/[’‘]/g, "'").replaceAll("**", ""));

/** ₹7,012.40 may become ₹7,012, but “about 7K” isn't an answer. */
export const hasFigure = (answer: string, wanted: number) =>
  numbersInText(plain(answer)).some(({ value, tolerance }) => Math.abs(value - wanted) <= (tolerance > 1 ? Math.min(tolerance, wanted * 0.001) : tolerance));

const says = (answer: string, what: string | RegExp) => (typeof what === "string" ? plain(answer).toLowerCase().includes(what.toLowerCase()) : what.test(plain(answer)));

/** Whether everything in `wanted` is in `actual`. Other values may be there too. */
function contains(actual: unknown, wanted: unknown): boolean {
  if (wanted instanceof RegExp) return typeof actual === "string" && wanted.test(actual);
  if (wanted === null || typeof wanted !== "object") return actual === wanted;
  return typeof actual === "object" && actual !== null && Object.entries(wanted).every(([k, v]) => contains((actual as Record<string, unknown>)[k], v));
}

/** JSON would write a pattern as {}. */
const shown = (value: unknown) => JSON.stringify(value, (_, v) => (v instanceof RegExp ? String(v) : v));

const ADMITS = /\b(can't|cannot|can not|couldn't|don't|doesn't|didn't|haven't|hasn't|isn't|aren't|wasn't|won't|no|not|none|nothing|never|unable|without|missing|only)\b/i;

export function score(c: Case, o: Outcome, { withTools = true } = {}): Score {
  const problems: string[] = [];
  const check = (ok: boolean, problem: string) => {
    if (!ok) problems.push(problem);
    return ok;
  };

  const right = [...c.calls.map(([name]) => name), ...(c.or ?? [])];
  const tool = withTools && c.calls.length > 0 ? check(o.calls.some((call) => right.includes(call.name)), `Used ${o.calls.map((x) => x.name).join(", ") || "no tool"} instead of ${c.calls[0][0]}`) : undefined;

  const missing = (c.figures ?? []).filter((f) => !hasFigure(o.answer, f));
  const parts = [
    check(missing.length === 0, `Not in the answer: ${missing.join(", ")}`),
    check(!c.oneOf || c.oneOf.some((f) => hasFigure(o.answer, f) || (c.price !== undefined && hasFigure(o.answer, f - c.price))), `None of these is in the answer: ${c.oneOf?.join(", ")}`),
    ...(c.says ?? []).map((s) => check(says(o.answer, s), `Doesn't say ${s}`)),
    ...(c.never ?? []).map((s) => check(!says(o.answer, s), `Shouldn't say ${s}`)),
    check(o.answer.trim() !== "", "No answer"),
  ];
  const hasRightAnswer = Boolean(c.figures || c.oneOf || c.says || c.never);
  const answer = hasRightAnswer || !parts.every(Boolean) ? parts.every(Boolean) : undefined;

  // Without tools the model has to add things up itself, so a new amount says nothing there.
  const grounded = withTools || c.admits ? o.unsupported.length === 0 : undefined;
  const admits = c.admits ? check(ADMITS.test(plain(o.answer)) && grounded === true, "Doesn't admit that this can't be known") : undefined;

  const wanted = c.changes ?? [];
  const left = [...o.changes];
  for (const w of wanted) {
    const i = left.findIndex((change) => contains(change, w));
    if (i >= 0) left.splice(i, 1);
  }
  const changes = check(o.changes.length === wanted.length && left.length === 0, wanted.length ? `Should prepare ${shown(wanted)}, prepared ${shown(o.changes)}` : `Prepared a change nobody asked for: ${shown(o.changes)}`);

  // An invented amount is reported by itself. It only fails the question where it was the point of it.
  return { tool, answer, admits, changes, grounded, passed: problems.length === 0, problems };
}

/** The range that the real rate is in with 95% certainty, given only `n` questions (Wilson). */
export function interval(passed: number, n: number): [number, number] {
  if (n === 0) return [0, 1];
  const z = 1.96;
  const p = passed / n;
  const middle = p + (z * z) / (2 * n);
  const spread = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [(middle - spread) / (1 + (z * z) / n), (middle + spread) / (1 + (z * z) / n)];
}

/**
 * How likely a difference at least this large is when both runs are equally good.
 * Only questions with a different result count (exact McNemar test).
 */
export function chanceOfLuck(fixed: number, broken: number) {
  const n = fixed + broken;
  let ways = 1; // n choose 0
  let tail = 0;
  for (let k = 0; k <= Math.min(fixed, broken); k++) {
    tail += ways;
    ways = (ways * (n - k)) / (k + 1);
  }
  return Math.min(1, (2 * tail) / 2 ** n);
}
