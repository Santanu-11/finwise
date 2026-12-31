import { costOf } from "../lib/aiPrices";
import { CASES, groupOf, GROUPS } from "./cases";
import { chanceOfLuck, interval, score, type Checks, type Outcome, type Score } from "./score";
import { caseKey, casesFor, newCasesFor, type Mode } from "./setup";

export type Run = {
  id: string;
  /** Given by hand, for example "shorter prompt". */
  name: string;
  mode: Mode;
  model: string;
  fingerprint: string;
  updated: string;
  results: Record<string, Outcome & { key: string }>;
};

const percent = (n: number) => `${Math.round(n * 100)}%`;
const median = (numbers: number[]) => [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)] ?? 0;

export function scoresOf(run: Run, cases = casesFor(run.mode)) {
  const scores = new Map<string, Score>();
  for (const c of cases) {
    const o = run.results[c.id];
    if (o?.key === caseKey(c)) scores.set(c.id, score(c, o, { withTools: run.mode === "agent" }));
  }
  return scores;
}

export const isComplete = (run: Run) => scoresOf(run).size === casesFor(run.mode).length;

function rate(scores: Iterable<Score>, check: keyof Checks | "passed") {
  const results = [...scores].map((s) => s[check]).filter((x) => x !== undefined);
  return { passed: results.filter(Boolean).length, of: results.length };
}
const shown = ({ passed, of }: { passed: number; of: number }) => (of ? `${percent(passed / of)} (${passed}/${of})` : "–");

export function summary(run: Run) {
  const scores = scoresOf(run);
  const outcomes = [...scores.keys()].map((id) => run.results[id]);
  const all = rate(scores.values(), "passed");
  const [low, high] = interval(all.passed, all.of);
  const tokens = outcomes.reduce((t, o) => ({ input: t.input + o.usage.input, output: t.output + o.usage.output }), { input: 0, output: 0 });
  const cost = costOf(run.model, tokens, run.updated.slice(0, 10));
  const each = outcomes.length || 1;
  return {
    name: `${run.name || (run.mode === "agent" ? `Agent ${run.fingerprint.slice(0, 4)}` : "No tools, all data in the prompt")}`,
    model: run.model,
    passed: `**${percent(all.of ? all.passed / all.of : 0)}** (${all.passed}/${all.of})`,
    unseen: shown(rate(scoresOf(run, newCasesFor(run.mode)).values(), "passed")),
    range: `${percent(low)}–${percent(high)}`,
    tool: shown(rate(scores.values(), "tool")),
    answer: shown(rate(scores.values(), "answer")),
    admits: shown(rate(scores.values(), "admits")),
    grounded: shown(rate(scores.values(), "grounded")),
    time: `${(median(outcomes.map((o) => o.ms)) / 1000).toFixed(1)} s`,
    tokens: Math.round((tokens.input + tokens.output) / each).toLocaleString("en-IN"),
    cost: cost === null ? "unknown" : `$${((cost / each) * 1000).toFixed(2)}`,
    date: run.updated.slice(0, 10),
  };
}

const table = (head: string[], rows: string[][]) => [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.map((x) => x.replaceAll("|", "\\|").replaceAll("\n", " ")).join(" | ")} |`)].join("\n");

export function overview(runs: Run[]) {
  return table(
    ["Version", "Model", "Passed", "95% range", "New questions", "Right tool", "Right answer", "Admits it can't know", "No invented amounts", "Median time", "Tokens per answer", "Cost of 1,000 answers", "Date"],
    runs.map((r) => {
      const s = summary(r);
      return [s.name, s.model, s.passed, s.range, s.unseen, s.tool, s.answer, s.admits, s.grounded, s.time, s.tokens, s.cost, s.date];
    })
  );
}

/** What changed between two runs, on the questions both have answered. */
export function comparison(now: Run, before: Run) {
  const [a, b] = [scoresOf(now), scoresOf(before)];
  const both = [...a.keys()].filter((id) => b.has(id));
  const fixed = both.filter((id) => a.get(id)!.passed && !b.get(id)!.passed);
  const broken = both.filter((id) => !a.get(id)!.passed && b.get(id)!.passed);
  const luck = chanceOfLuck(fixed.length, broken.length);
  const passed = (scores: Map<string, Score>) => both.filter((id) => scores.get(id)!.passed).length;
  const verdict = luck < 0.05 ? (fixed.length > broken.length ? "better" : "worse") : "too close to call";
  return { shared: both.length, passedNow: passed(a), passedBefore: passed(b), fixed, broken, luck, verdict };
}

export function report(runs: Run[], latest: Run, before: Run | null) {
  const scores = scoresOf(latest);
  const lines = ["# Evals", "", "Written by `npm run eval`. Don't edit it by hand. How it works is explained in the main README.", ""];
  lines.push("## All runs", "", overview(runs), "");

  const s = summary(latest);
  lines.push(`## Latest: ${s.name}, ${s.model}`, "");
  if (!isComplete(latest)) lines.push(`> Not finished yet: ${scores.size} of ${casesFor(latest.mode).length} questions.`, "");
  lines.push(
    table(
      ["Questions about", "Passed", "Right tool", "Right answer"],
      Object.entries(GROUPS).map(([group, name]) => {
        const own = CASES.filter((c) => groupOf(c) === group).flatMap((c) => scores.get(c.id) ?? []);
        return [name, shown(rate(own, "passed")), shown(rate(own, "tool")), shown(rate(own, "answer"))];
      })
    ),
    ""
  );

  if (before) {
    const c = comparison(latest, before);
    const b = summary(before);
    lines.push(`## Compared with: ${b.name}, ${b.model}`, "");
    lines.push(`On the ${c.shared} questions both answered, ${c.passedBefore} passed before and ${c.passedNow} now. ${c.fixed.length} are fixed and ${c.broken.length} are broken.`, "");
    lines.push(`**Verdict: ${c.verdict}.** If both versions were equally good, a difference this large would show up in ${c.luck < 0.01 ? "fewer than 1%" : percent(c.luck)} of the comparisons just by luck.`, "");
    if (c.fixed.length) lines.push(`Fixed: ${c.fixed.join(", ")}`, "");
    if (c.broken.length) lines.push(`Broken: ${c.broken.join(", ")}`, "");
  }

  const unseen = scoresOf(latest, newCasesFor(latest.mode));
  lines.push("## New questions", "");
  if (unseen.size === 0) lines.push("Not asked yet. Run `npm run eval new`.", "");
  else {
    const missed = [...unseen].filter(([, s]) => !s.passed).map(([id]) => id);
    lines.push(`${shown(rate(unseen.values(), "passed"))} passed. ${missed.length ? `Missed: ${missed.join(", ")}.` : ""}`, "");
    lines.push("Only the names are listed on purpose. Once an answer has been used to improve the agent, its question belongs to the other hundred.", "");
  }

  const failed = CASES.filter((c) => scores.get(c.id)?.passed === false);
  lines.push(`## Failed questions (${failed.length})`, "", "Read these before changing anything. Sometimes the check is wrong and not the answer.", "");
  for (const c of failed) {
    const o = latest.results[c.id];
    lines.push(`### ${c.id}`, "", `**Asked:** ${c.ask}`, "", ...o.answer.trim().split("\n").map((l) => `> ${l}`), "");
    if (o.calls.length) lines.push(`Looked up: ${o.calls.map((x) => `\`${x.name}(${JSON.stringify(x.args)})\``).join(", ")}`, "");
    lines.push(...scores.get(c.id)!.problems.map((p) => `- ${p}`), "");
  }

  const invented = CASES.filter((c) => scores.get(c.id)?.passed && scores.get(c.id)!.grounded === false);
  if (invented.length) {
    lines.push("## Passed, but with an amount that isn't in the data", "");
    lines.push(...invented.map((c) => `- ${c.id}: ${latest.results[c.id].unsupported.join(", ")}`), "");
  }
  return lines.join("\n");
}
