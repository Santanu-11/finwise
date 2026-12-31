import { describe, expect, it, vi } from "vitest";
import { isNamedAmount, unsupportedAmounts } from "@/lib/agent/grounding";
import type { Span } from "@/lib/aiSpan";
import { isBrokenReply, MAX_STEPS, runAgent } from "@/lib/agent/loop";
import { TOOL_SPECS, TOOLS } from "@/lib/agent/tools";
import type { AgentEvent, FinanceData, Model, ModelEvent, ToolContext, ToolResult } from "@/lib/agent/types";
import type { Expense } from "@/lib/types";

const expense = (date: string, category: string, amount: number, note = ""): Expense => ({ id: `${date}${category}${amount}`, date, category, amount, note });
const rows = [
  expense("2026-12-05", "Food", 450, "Swiggy"),
  expense("2026-12-02", "Shopping", 9000, "Diwali sale"),
  expense("2026-11-20", "Food", 300, "Swiggy"),
  expense("2026-11-03", "Shopping", 1000),
  expense("2026-10-03", "Food", 700),
];
const data = (over: Partial<FinanceData> = {}): FinanceData => ({
  expenses: async (from, to) => rows.filter((e) => e.date >= from && e.date <= to),
  plan: async () => ({ monthlyIncome: 20000, limits: [{ category: "Food", amount: 500 }] }),
  goals: async () => [{ id: "g1", name: "New laptop", target: 80000, saved: 52000, targetDate: null }],
  ...over,
});
const context = (over?: Partial<FinanceData>): ToolContext => ({ data: data(over), today: "2026-12-27", currency: "INR" });

type Script = (results: ToolResult[], mayCallTools: boolean, step: number) => ModelEvent[];
const scripted = (script: Script, name = "test"): Model & { got: ToolResult[][]; remarks: (string | undefined)[] } => {
  const got: ToolResult[][] = [];
  const remarks: (string | undefined)[] = [];
  return {
    name,
    timeoutMs: 1000,
    got,
    remarks,
    start: () => {
      let step = 0;
      return {
        async *step(results, mayCallTools, _, remark) {
          got.push(results);
          remarks.push(remark);
          yield* script(results, mayCallTools, ++step);
        },
      };
    },
  };
};
const call = (name: string, args: unknown = {}): ModelEvent => ({ type: "call", call: { name, args } });
const say = (text: string): ModelEvent => ({ type: "text", text });

async function run(models: Model | Model[], ctx = context(), worthRetrying?: (e: unknown) => boolean, question = "Question about ₹40,000") {
  const events: AgentEvent[] = [];
  const spans: Span[] = [];
  const messages = [{ role: "user" as const, text: question }];
  for await (const e of runAgent({ models: [models].flat(), messages, ctx, signal: new AbortController().signal, worthRetrying, onSpan: (s) => void spans.push(s) })) events.push(e);
  const done = events.find((e) => e.type === "done");
  return { events, spans, stats: done?.type === "done" ? done.stats : null };
}

describe("the agent loop", () => {
  it("runs tools at the same time, returns them in order, and then answers", async () => {
    const model = scripted((_, __, step) =>
      step === 1 ? [call("compare_months", { month: "2026-12", comparedWith: "2026-11" }), call("find_expenses", { from: "2026-11-01", to: "2026-12-31", text: "swiggy" })] : [say("You spent **₹8,150** more.")]
    );
    const { events, stats } = await run(model);
    expect(events.map((e) => e.type)).toEqual(["tool", "tool", "tool_done", "tool_done", "text", "done"]);
    const [compared, found] = model.got[1];
    expect(compared).toMatchObject({ name: "compare_months", response: { spent: 9450, spentBefore: 1300, change: 8150, categories: [{ category: "Shopping", change: 8000 }, { category: "Food", change: 150 }] } });
    expect(compared.response.warning).toMatch("isn't over yet");
    expect(found.response).toMatchObject({ count: 2, total: 750 });
    expect(stats).toMatchObject({ steps: 2, unsupported: [] });
  });

  it("gives mistakes back to the model instead of crashing", async () => {
    const model = scripted((_, __, step) =>
      step === 1
        ? [call("delete_everything"), call("month_summary", { month: "December" }), call("find_expenses", { from: "2026-12-31", to: "2026-12-01" }), call("constructor")]
        : [say("Sorry.")]
    );
    const { events } = await run(model);
    expect(model.got[1].map((r) => r.response.error)).toEqual([
      "There is no tool called delete_everything",
      "month: Use YYYY-MM",
      "from has to be before to",
      "There is no tool called constructor",
    ]);
    expect(events.at(-1)?.type).toBe("done");
  });

  it("hides the details when a lookup crashes", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const model = scripted((_, __, step) => (step === 1 ? [call("savings_goals")] : [say("Sorry.")]));
    const { events } = await run(model, context({ goals: () => Promise.reject(new Error("password=secret")) }));
    expect(model.got[1][0].response).toEqual({ error: "This couldn't be looked up right now" });
    expect(events.find((e) => e.type === "tool_done")).toMatchObject({ ok: false });
  });

  it("lets the model correct an amount that came from nowhere, once", async () => {
    const fixes = scripted((_, __, step) => (step === 1 ? [call("month_summary", { month: "2026-11" })] : [say(step === 2 ? "You spent ₹1,310." : "You spent ₹1,300.")]));
    const { events, stats } = await run(fixes);
    expect(fixes.remarks[2]).toMatch("₹1,310");
    expect(events.filter((e) => e.type === "text").map((e) => e.type === "text" && [e.step, e.text])).toEqual([[2, "You spent ₹1,310."], [3, "You spent ₹1,300."]]);
    expect(stats).toMatchObject({ steps: 3, unsupported: [] });

    const stubborn = scripted(() => [say("You spent ₹9,999.")]);
    expect((await run(stubborn)).stats).toMatchObject({ steps: 2, unsupported: ["₹9,999"] });
  });

  it("asks again when a reply is cut off, and gives up on nonsense", async () => {
    for (const text of ["_", "Preferences:", "", "Based on your"]) expect(isBrokenReply(text), text).toBe(true);
    for (const text of ["Yes.", "₹500", "12 times", "How much was it?", "हाँ।", "Your most expensive month was May"]) expect(isBrokenReply(text), text).toBe(false);

    const cutOff = scripted((_, __, step) => [say(step === 1 ? "Preferences:" : "You spent ₹40,000.")]);
    const { stats } = await run(cutOff);
    expect(cutOff.remarks[1]).toMatch("cut off");
    expect(stats).toMatchObject({ steps: 2, corrections: 1 });
    await expect(run(scripted(() => [say("_")]))).rejects.toThrow("no answer");
    expect((await run(scripted(() => [say("Sorry")]))).stats?.steps).toBe(2); // odd, but readable
  });

  it("reports every model call and every tool, without what was said", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const broken = scripted((_, __, step) => {
      if (step === 2) throw Object.assign(new Error("secret question"), { status: 503 });
      return [call("month_summary", { month: "2026-11" }), call("month_summary", { month: "nonsense" }), call("rm -rf"), { type: "usage", usage: { input: 900, output: 20 } }];
    }, "main");
    const { spans } = await run([broken, scripted(() => [say("All done.")], "backup")]);
    expect(spans.map((s) => [s.kind, s.name, s.error])).toEqual([
      ["model", "main", undefined],
      ["tool", "month_summary", undefined],
      ["tool", "month_summary", "refused"],
      ["tool", "unknown", "refused"],
      ["model", "main", "503"],
      ["model", "backup", undefined],
    ]);
    expect(spans[0]).toMatchObject({ input: 900, output: 20 });
    expect(spans.every((s) => s.at >= 0 && s.ms >= 0)).toBe(true);
    expect(JSON.stringify(spans)).not.toMatch(/secret|2026-11|nonsense/);
  });

  it("stops a model that keeps calling tools", async () => {
    const allowed: boolean[] = [];
    const model = scripted((_, may) => (allowed.push(may), may ? [call("savings_goals")] : [say("Enough.")]));
    expect((await run(model)).stats?.steps).toBe(MAX_STEPS);
    expect(allowed).toEqual([true, true, true, true, true, false]);
  });

  it("starts over with the next model, without looking anything up twice", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const goals = vi.fn(data().goals);
    const broken = scripted((_, __, step) => {
      if (step === 2) throw new Error("503");
      return [call("savings_goals")];
    });
    const backup = scripted((_, __, step) => (step === 1 ? [call("savings_goals")] : [say("Fine.")]), "backup");
    const { events, stats } = await run([broken, backup], context({ goals }));
    expect(events.map((e) => e.type)).toEqual(["tool", "tool_done", "restart", "tool", "tool_done", "text", "done"]);
    expect(stats?.model).toBe("backup");
    expect(goals).toHaveBeenCalledTimes(1);
  });

  it("doesn't bother the next model when it would be refused too, and reports an empty answer", async () => {
    const refused = scripted(() => {
      throw new Error("401");
    });
    const backup = scripted(() => [say("Fine.")]);
    await expect(run([refused, backup], context(), () => false)).rejects.toThrow("401");
    expect(backup.got).toHaveLength(0);
    await expect(run(scripted(() => [say(" ")]))).rejects.toThrow("no answer");
  });

  it("gives up on a model that never replies", async () => {
    const silent: Model = {
      name: "silent",
      timeoutMs: 30,
      start: () => ({
        async *step(_, __, signal) {
          await new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
          yield say("late");
        },
      }),
    };
    await expect(run(silent)).rejects.toMatchObject({ name: "TimeoutError" });
  });
});

describe("changes", () => {
  it("are only prepared, once each, and checked first", async () => {
    const model = scripted((_, __, step) =>
      step === 1
        ? [
            call("add_expense", { category: "food", amount: 500.456, note: "Coffee" }),
            call("add_expense", { category: "Food", amount: 500.456, note: "Coffee" }),
            call("set_budget", { category: "Food", amount: 4000 }),
            call("add_to_goal", { goal: "laptop", amount: 1000 }),
            call("add_to_goal", { goal: "car", amount: 1000 }),
          ]
        : [say("Ready to confirm.")]
    );
    const { events } = await run(model, context(), undefined, "Coffee was 500.456, set food to 4k and put 1,000 into the laptop and the car");
    const proposals = events.flatMap((e) => (e.type === "proposal" ? [e.proposal] : []));
    expect(proposals.map((p) => p.title)).toEqual(["Add ₹500.46 to Food", "Set the Food budget to ₹4,000", "Put ₹1,000 into New laptop"]);
    expect(proposals[0].action).toEqual({ type: "add_expense", expense: { category: "Food", amount: 500.46, note: "Coffee", date: "2026-12-27", currency: "INR" } });
    expect(proposals[1].details[0]).toEqual({ label: "Now", value: "₹500" });
    expect(model.got[1][0].response.status).toBe("waiting for the user");
    expect(model.got[1][4].response.error).toMatch("The goals are: New laptop");
  });

  it("can't take more out of a goal than it holds", async () => {
    const model = scripted((_, __, step) => (step === 1 ? [call("add_to_goal", { goal: "laptop", amount: -60000 })] : [say("No.")]));
    expect((await run(model, context(), undefined, "Take out 60,000")).events.some((e) => e.type === "proposal")).toBe(false);
    expect(model.got[1][0].response.error).toMatch("only has 52000");
  });

  it("need an amount that the user said", async () => {
    const model = scripted((_, __, step) => (step === 1 ? [call("add_expense", { category: "Food", amount: 1500, note: "Dinner" })] : [say("How much was it?")]));
    const { events } = await run(model, context(), undefined, "Add yesterday's dinner");
    expect(model.got[1][0].response.error).toMatch("The user never said this amount");
    expect(events.map((e) => e.type)).toEqual(["text", "done"]);
  });

  it("only use categories that exist", async () => {
    const model = scripted((_, __, step) =>
      step === 1 ? [call("add_expense", { category: "Food & Dining", amount: 350 })] : step === 2 ? [call("add_expense", { category: "Food", amount: 350 })] : [say("Ready.")]
    );
    const { events } = await run(model, context(), undefined, "350 for lunch");
    expect(model.got[1][0].response.error).toMatch("Use the one that fits best: Food, Groceries");
    expect(events.filter((e) => e.type === "tool_done")).toMatchObject([{ ok: false, retried: true }, { ok: true }]);
    expect(events.filter((e) => e.type === "proposal")).toHaveLength(1);
  });
});

describe("isNamedAmount", () => {
  const known = [{ budget: 4000, spent: 2797.5 }];
  it("accepts what was said, looked up, or worked out from it", () => {
    for (const [amount, text] of [[350, "350 on lunch"], [-2000, "take 2,000 out"], [5000, "५००० डालो"], [150000, "1.5 lakh"], [4500, "raise it by 500"], [4400, "raise it by 10%"], [3500, "500 less"], [2797.5, "as much as I spent"], [240, "3 coffees at 80"], [300, "my share of 900 for 3"], [50, "fifty rupees for tea"]] as const) {
      expect(isNamedAmount(amount, [text], known), text).toBe(true);
    }
  });
  it("refuses the rest", () => {
    for (const [amount, text] of [[1500, "add yesterday's dinner"], [1500, "add dinner from 19 December"], [100, "put some money aside"]] as const) expect(isNamedAmount(amount, [text], known), text).toBe(false);
  });
});

describe("the tools", () => {
  const ask = (name: string, args: object, over?: Partial<FinanceData>) => TOOLS[name].run(TOOLS[name].input.parse(args), context(over)).then((o) => o.result);
  it("name the newest and the largest, however the list is sorted", async () => {
    expect(await ask("find_expenses", { from: "2026-01-01", to: "2026-12-31", limit: 1 })).toMatchObject({ newest: { date: "2026-12-05", amount: 450 }, largest: { amount: 9000 }, listSortedBy: "largest" });
  });
  it("can leave out a category, and refuse options that don't exist", async () => {
    expect(await ask("find_expenses", { from: "2026-01-01", to: "2026-12-31", excludeCategory: "shopping" })).toMatchObject({ count: 3, largest: { amount: 700 } });
    const model = scripted((_, __, step) => (step === 1 ? [call("find_expenses", { from: "2026-01-01", to: "2026-12-31", without: "Rent" })] : [say("Sorry.")]));
    await run(model);
    expect(model.got[1][0].response.error).toMatch("There is no option called without. The options are: from, to");
  });
  it("suggest notes that look like the word that wasn't found", async () => {
    const notes = [expense("2026-03-21", "Health", 12500, "Dental treatment"), expense("2026-03-22", "Food", 90, "Chai")];
    expect(await ask("find_expenses", { from: "2026-01-01", to: "2026-12-31", text: "dentist" }, { expenses: async () => notes })).toMatchObject({ count: 0, similarNotes: ["Dental treatment"] });
  });
  it("don't claim an income for a month without any entries", async () => {
    expect(await ask("month_summary", { month: "2024-03" })).toMatchObject({ monthlyIncome: null, leftFromIncome: null, warning: expect.stringContaining("isn't known") });
    expect(await ask("month_summary", { month: "2026-11" })).toMatchObject({ monthlyIncome: 20000, leftFromIncome: 18700 });
  });
  it("offer the model no way to say whose data it wants", () => {
    expect(TOOL_SPECS).toHaveLength(10);
    expect(JSON.stringify(TOOL_SPECS)).not.toMatch(/user_?id|email|account/i);
    for (const t of TOOL_SPECS) expect(t.parameters).toMatchObject({ type: "object" });
  });
});

describe("unsupportedAmounts", () => {
  const sources = [{ spent: 43865, list: [{ amount: 7324.5 }] }, "Can I afford ₹40,000?"];
  const check = (answer: string) => unsupportedAmounts(answer, sources);
  it("accepts figures from the tools and the question, also rounded", () =>
    expect(check("₹43,865 and Rs. 7,324.50, about ₹7,325, ₹43.9K, INR 40000, ₹0.4 lakh, 5 times, 12%, in 2027")).toEqual([]));
  it("finds the ones that came from nowhere", () => expect(check("₹43,865 minus ₹7,324.50 is ₹36,540.50. That is ₹36,540.50!")).toEqual(["₹36,540.50"]));
});
