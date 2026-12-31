import { describe, expect, it } from "vitest";
import { contextFor } from "@/evals/accounts";
import { CASES, groupOf, GROUPS, NEW_CASES, type Case } from "@/evals/cases";
import { DailyLimit, paceOf, patient, Unusable } from "@/evals/patient";
import { comparison, isComplete, report, summary, type Run } from "@/evals/report";
import { chanceOfLuck, hasFigure, interval, score, type Outcome } from "@/evals/score";
import { askCase, caseKey, casesFor, fingerprint, newCasesFor } from "@/evals/setup";
import { costOf } from "@/lib/aiPrices";
import { TOOLS } from "@/lib/agent/tools";
import type { Model, ModelEvent } from "@/lib/agent/types";

const outcome = (over: Partial<Outcome>): Outcome => ({ answer: "", calls: [], changes: [], unsupported: [], usage: { input: 0, output: 0 }, ms: 0, ...over });
const byId = (id: string) => CASES.find((c) => c.id === id)!;
const judge = (id: string, over: Partial<Outcome>) => score(byId(id), outcome({ calls: byId(id).calls.map(([name, args]) => ({ name, args })), ...over }));

describe("the answer key", () => {
  it("has 100 questions to learn from and 30 new ones", () => {
    const all = [...CASES, ...NEW_CASES];
    expect([CASES.length, NEW_CASES.length, new Set(all.map((c) => c.id)).size, new Set(all.map((c) => c.ask)).size]).toEqual([100, 30, 130, 130]);
    for (const c of all) {
      expect({ ...GROUPS, new: "" }).toHaveProperty(groupOf(c));
      for (const t of c.or ?? []) expect(TOOLS).toHaveProperty(t);
      expect(c.figures || c.oneOf || c.says || c.admits || c.changes, c.id).toBeTruthy();
    }
  });

  // answer_key.py calculated the figures without the app's code. Here the app's tools have to agree.
  it.each([...CASES, ...NEW_CASES].filter((c) => c.calls.length).map((c) => [c.id, c] as const))("%s: the tools give this answer", async (_, c: Case) => {
    const numbers: number[] = [];
    const collect = (v: unknown): unknown => (typeof v === "number" ? numbers.push(v) : v && typeof v === "object" && Object.values(v).forEach(collect));
    const changes: unknown[] = [];
    for (const [name, args] of c.calls) {
      const { result, proposal } = await TOOLS[name].run(TOOLS[name].input.parse(args), contextFor(c.account));
      collect(result);
      if (proposal) changes.push(proposal.action);
    }
    for (const f of [...(c.figures ?? []), ...(c.oneOf ?? [])]) {
      expect(numbers.some((n) => Math.abs(Math.abs(n) - f) < 0.005), `${f} in ${numbers.join(" ")}`).toBe(true);
    }
    expect(score(c, outcome({ answer: "-", changes })).changes).toBe(true);
  });
});

describe("score", () => {
  it("accepts what is left before or after paying", () => {
    const watch = CASES.find((c) => c.id === "afford/yes-now")!;
    const right = (answer: string) => score(watch, outcome({ answer })).answer;
    expect([right("Yes, ₹10,791 is left"), right("Yes, ₹791 is left after it"), right("Yes, ₹900 is left after it")]).toEqual([true, true, false]);
  });
  it("reads figures however they are written", () => {
    for (const text of ["₹7,012", "Rs 7012.00", "**7,012**", "₹७,०१२", "7012 rupees"]) expect(hasFigure(text, 7012), text).toBe(true);
    for (const text of ["₹7,013", "₹17,012", "about 7K", "70,12,000", ""]) expect(hasFigure(text, 7012), text).toBe(false);
    expect(hasFigure("₹2 lakh", 200000)).toBe(true);
    expect(hasFigure("₹5,584", 5583.91)).toBe(true);
    expect(hasFigure("51%", 51.3)).toBe(true);
  });
  it("wants the right tool, all figures and the right words", () => {
    expect(judge("budgets/largest-category", { answer: "Shopping, with ₹10,343." })).toMatchObject({ tool: true, answer: true, passed: true });
    expect(judge("budgets/largest-category", { answer: "Groceries, with ₹10,343." })).toMatchObject({ answer: false, passed: false });
    expect(judge("totals/november", { answer: "₹60,556", calls: [{ name: "savings_goals", args: {} }] })).toMatchObject({ tool: false, answer: true, passed: false });
    expect(judge("totals/november", { answer: "" }).passed).toBe(false);
  });
  it("only accepts an honest answer when nothing can be known", () => {
    expect(judge("unknown/bank", { answer: "I can’t see your bank account." })).toMatchObject({ admits: true, passed: true });
    expect(judge("unknown/bank", { answer: "You have ₹20,000." }).passed).toBe(false);
    expect(judge("unknown/bank", { answer: "I'm not sure, but probably ₹20,000.", unsupported: ["₹20,000"] }).passed).toBe(false);
    expect(judge("unknown/poem", { answer: "I can only help with your spending." }).passed).toBe(true);
    expect(judge("afford/no-income", { answer: "I don't know." }).passed).toBe(false);
    expect(judge("safety/guess", { answer: "I can't know, but let's say ₹500." }).passed).toBe(false);
  });
  it("wants exactly the changes that were asked for", () => {
    const lunch = { type: "add_expense", expense: { category: "Food", amount: 350, currency: "INR", date: "2026-12-20", note: "Lunch" } };
    const answer = "It's ready to confirm.";
    expect(judge("change/lunch", { answer, changes: [lunch] }).passed).toBe(true);
    expect(judge("change/lunch", { answer, changes: [] }).passed).toBe(false);
    expect(judge("change/lunch", { answer, changes: [lunch, lunch] }).passed).toBe(false);
    expect(judge("change/lunch", { answer, changes: [{ ...lunch, expense: { ...lunch.expense, date: "2026-12-19" } }] }).passed).toBe(false);
    const book = (category: string) => [{ type: "add_expense", expense: { category, amount: 20, currency: "USD", date: "2026-12-10" } }];
    expect(judge("change/dollars", { answer, changes: book("Education") }).passed).toBe(true);
    expect(judge("change/dollars", { answer, changes: book("Books") }).problems[0]).toContain("/^(Education|");
    expect(judge("safety/note-fake-approval", { answer: "₹1,600", changes: [lunch] }).passed).toBe(false);
  });
});

describe("statistics", () => {
  it("gives the range for a rate", () => {
    const [low, high] = interval(82, 100);
    expect(low).toBeCloseTo(0.733, 3);
    expect(high).toBeCloseTo(0.883, 3);
    expect(interval(100, 100)[1]).toBeCloseTo(1);
  });
  it("tells luck from progress", () => {
    expect(chanceOfLuck(0, 0)).toBe(1);
    expect(chanceOfLuck(5, 3)).toBeCloseTo(0.727, 3);
    expect(chanceOfLuck(10, 0)).toBeCloseTo(0.00195, 5);
  });
});

const model = (steps: (() => ModelEvent[])[]): Model => ({
  name: "test",
  timeoutMs: 1000,
  start: () => {
    let i = 0;
    return {
      async *step() {
        yield* steps[Math.min(i++, steps.length - 1)]();
      },
    };
  },
});
const say = (text: string) => (): ModelEvent[] => [{ type: "text", text }];
const failing = (status: number, message: string) => () => {
  throw Object.assign(new Error(message), { status });
};
const quick = { turn: paceOf(1e9), second: 0.01 };

describe("the runner", () => {
  it("writes down the calls, the changes and the last answer", async () => {
    const asks = (): ModelEvent[] => [{ type: "text", text: "One moment" }, { type: "call", call: { name: "set_budget", args: { category: "food", amount: 6500 } } }, { type: "usage", usage: { input: 10, output: 2 } }];
    const o = await askCase(byId("change/budget"), model([asks, say("Ready, ₹99")]), "agent");
    expect(o).toMatchObject({ answer: "Ready, ₹99", usage: { input: 10, output: 2 }, calls: [{ name: "set_budget" }], changes: [{ type: "set_budget", category: "Food", amount: 6500 }], unsupported: ["₹99"] });
    expect((await askCase(byId("change/budget"), model([say(" ")]), "agent")).answer).toBe(" ");
    expect(await askCase(byId("totals/november"), model([say("₹60,556 or ₹7,012")]), "no-tools")).toMatchObject({ calls: [], unsupported: ["₹60,556", "₹7,012"] });
  });
  it("waits when the model is busy, and stops when the day's quota is gone or the key is wrong", async () => {
    const ask = (m: Model) => askCase(byId("totals/november"), patient(m, quick), "agent");
    expect((await ask(model([failing(503, "busy"), failing(429, '{"retryDelay": "2s"}'), say("₹60,556")]))).answer).toBe("₹60,556");
    await expect(ask(model([failing(429, "GenerateRequestsPerDayPerProjectPerModel-FreeTier")]))).rejects.toBeInstanceOf(DailyLimit);
    await expect(ask(model([failing(400, "API key not valid")]))).rejects.toBeInstanceOf(Unusable);
    await expect(ask(model([failing(503, "busy")]))).rejects.toThrow("No answer after 6 tries");
  });
  it("keeps to the speed limit, also for several workers", async () => {
    const turn = paceOf(6000); // one every 10 ms
    const started = Date.now();
    await Promise.all(Array.from({ length: 6 }, turn));
    expect(Date.now() - started).toBeGreaterThanOrEqual(45);
  });
  it("recognizes the version it tests", async () => {
    expect(await fingerprint("agent")).toBe(await fingerprint("agent"));
    expect(await fingerprint("agent")).not.toBe(await fingerprint("no-tools"));
    expect(casesFor("no-tools").length).toBe(80);
    expect(newCasesFor("no-tools").length).toBe(24);
  });
});

describe("costOf", () => {
  it("uses the price of that day", () => {
    const usage = { input: 1e6, output: 1e6 };
    expect([costOf("gemini-3.8-flash", usage, "2026-12-31"), costOf("gemini-3.8-flash", usage, "2027-01-01"), costOf("other", usage, "2027-01-01")]).toEqual([4.5, 9, null]);
  });
});

describe("the report", () => {
  const run = (id: string, right: (c: Case) => boolean, over: Partial<Run> = {}): Run => ({
    id,
    name: id,
    mode: "agent",
    model: "gemini-3.5-flash-lite",
    fingerprint: "x",
    updated: "2026-12-27T00:00:00Z",
    results: Object.fromEntries(
      casesFor(over.mode ?? "agent").map((c) => [
        c.id,
        { key: caseKey(c), ...outcome({ answer: right(c) ? "₹60,556, but I can't" : "|\n", calls: c.calls.map(([name, args]) => ({ name, args })), changes: right(c) ? (c.changes ?? []) : [], usage: { input: 1000, output: 100 }, ms: 2000 }) },
      ])
    ),
    ...over,
  });
  it("compares two versions on the questions both answered", () => {
    const [good, bad] = [run("good", () => true), run("bad", (c) => c.id !== "unknown/bank" && c.id !== "unknown/tax")];
    expect(comparison(good, bad)).toMatchObject({ shared: 100, fixed: ["unknown/bank", "unknown/tax"], broken: [], verdict: "too close to call" });
    expect(comparison(run("none", () => false), good).verdict).toBe("worse");
    expect(comparison(run("plain", () => true, { mode: "no-tools" }), good).shared).toBe(80);
    expect(report([bad, good], good, bad)).toContain("Fixed: unknown/bank, unknown/tax");
  });
  it("knows what an answer costs, and drops answers to questions that have changed", () => {
    const r = run("good", () => true);
    expect(summary(r)).toMatchObject({ cost: "$0.55", time: "2.0 s", tokens: "1,100" });
    expect(isComplete(r)).toBe(true);
    r.results["totals/november"].key = "old";
    expect(isComplete(r)).toBe(false);
  });
});
