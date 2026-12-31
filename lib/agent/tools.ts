import { z } from "zod";
import { summarizeMonth } from "../budget";
import { canonicalCategory, CATEGORIES } from "../categories";
import { formatShort, roundMoney } from "../currency";
import { formatDate, isRealDate, monthLabel, monthRange, shiftMonth } from "../dates";
import { affordability, forecastMonth, historyStart } from "../forecast";
import { goalStatus } from "../goals";
import type { Expense } from "../types";
import { actionSchema, type Action } from "./actions";
import type { Fact, ToolContext, ToolOutput, ToolSpec } from "./types";

/** A mistake the model can fix itself, so it gets to read the message. */
export class ToolError extends Error {}

const monthArg = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use YYYY-MM");
const dateArg = z.string().refine(isRealDate, "Use a real date as YYYY-MM-DD");
const categoryArg = z.string().trim().min(2).max(40);
const ownCategoryArg = categoryArg.describe(`${CATEGORIES.join(", ")}, or another one the user already has. Food also covers eating out, and Transport covers fuel`);

type Tool<S extends z.ZodType = z.ZodType> = {
  description: string;
  input: S;
  /** What the user sees while it runs. */
  label: (input: z.infer<S>, ctx: ToolContext) => string;
  /** Only for tools that prepare a change: the amount in it, which has to come from the user. */
  changes?: (input: z.infer<S>) => number;
  run: (input: z.infer<S>, ctx: ToolContext) => Promise<ToolOutput>;
};
const tool = <S extends z.ZodType>(t: Tool<S>) => t as unknown as Tool;

const lastDay = (month: string) => new Date(monthRange(month).end.getTime() - 1).toISOString().slice(0, 10);
const byMonth = (ctx: ToolContext, from: string, to = from) => ctx.data.expenses(`${from}-01`, lastDay(to));
const inProgress = (month: string, ctx: ToolContext) => month === ctx.today.slice(0, 7);
const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 1000) / 10 : null);
const total = (rows: Expense[]) => roundMoney(rows.reduce((s, e) => s + e.amount, 0));
const money = (n: number, ctx: ToolContext) => formatShort(n, ctx.currency);
const change = (n: number, ctx: ToolContext) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${money(Math.abs(n), ctx)}`;
const sameCategory = (e: Expense, category?: string) => !category || canonicalCategory(e.category) === canonicalCategory(category);

/** Notes with a word that starts the same, so “dentist” still leads to “Dental treatment”. */
function similarNotes(wanted: string, rows: Expense[]) {
  const starts = wanted.split(/\s+/).filter((w) => w.length >= 4).map((w) => w.slice(0, 4));
  const words = (note: string) => note.toLowerCase().split(/[^\p{L}\p{N}]+/u);
  return [...new Set(rows.map((e) => e.note ?? "").filter((note) => words(note).some((w) => starts.includes(w.slice(0, 4)))))].slice(0, 5);
}

/** The model likes to make up categories such as “Food & Dining”. Those would never count towards a budget. */
async function ownCategory(wanted: string, ctx: ToolContext) {
  const [used, plan] = await Promise.all([ctx.data.expenses(`${shiftMonth(ctx.today.slice(0, 7), -12)}-01`, ctx.today), ctx.data.plan()]);
  const names = [...new Set([...CATEGORIES, ...plan.limits.map((l) => l.category), ...used.map((e) => canonicalCategory(e.category))])];
  const name = canonicalCategory(wanted);
  if (!names.includes(name)) throw new ToolError(`There is no category called ${name}. Use the one that fits best: ${names.join(", ")}`);
  return name;
}

function propose(action: unknown, card: (action: Action) => { title: string; button: string; done: string; details: Fact[] }): ToolOutput {
  const parsed = actionSchema.safeParse(action);
  if (!parsed.success) throw new ToolError(parsed.error.issues[0].message);
  const shown = card(parsed.data);
  return {
    result: {
      status: "waiting for the user",
      prepared: shown.title,
      note: "Nothing has changed yet. The user sees a card with a button and has to press it. Say that it is ready to confirm, never that it is done.",
    },
    facts: [],
    proposal: { ...shown, action: parsed.data },
  };
}

export const TOOLS: Record<string, Tool> = {
  month_summary: tool({
    description: "Income, spending, what is left and every category with its budget, for one month.",
    input: z.object({ month: monthArg.describe("YYYY-MM") }),
    label: ({ month }) => `Added up ${monthLabel(month)}`,
    async run({ month }, ctx) {
      const rows = await byMonth(ctx, month);
      const s = summarizeMonth(rows, await ctx.data.plan(), month);
      const empty = rows.length === 0;
      return {
        result: {
          month,
          monthInProgress: inProgress(month, ctx),
          ...(empty ? { warning: "Nothing was entered for this month, so it isn't known what was spent, earned or left" } : {}),
          monthlyIncome: empty ? null : s.income,
          spent: s.spent,
          leftFromIncome: empty ? null : s.left,
          totalOfAllBudgets: s.budgeted,
          categories: s.categories.map((c) => ({
            category: c.category,
            spent: c.spent,
            expenses: c.count,
            percentOfSpending: percent(c.spent, s.spent),
            budget: c.limit,
            leftInBudget: c.limit === null ? null : Math.max(0, roundMoney(c.limit - c.spent)),
            overBudgetBy: c.limit === null ? null : Math.max(0, roundMoney(c.spent - c.limit)),
          })),
        },
        facts: [
          { label: "Spent", value: money(s.spent, ctx) },
          ...(s.income === null || empty ? [] : [{ label: "Income", value: money(s.income, ctx) }]),
          ...[...s.categories].sort((a, b) => b.spent - a.spent).filter((c) => c.spent > 0).slice(0, 4).map((c) => ({ label: c.category, value: money(c.spent, ctx) })),
        ],
      };
    },
  }),

  compare_months: tool({
    description: "How spending changed between two months, in total and per category. Use it for questions about why spending went up or down.",
    input: z.object({ month: monthArg.describe("The month the question is about, YYYY-MM"), comparedWith: monthArg.describe("The month to compare it with, YYYY-MM") }),
    label: ({ month, comparedWith }) => `Compared ${monthLabel(month)} with ${monthLabel(comparedWith)}`,
    async run({ month, comparedWith }, ctx) {
      const [now, before] = (await Promise.all([byMonth(ctx, month), byMonth(ctx, comparedWith)])).map((rows, i) =>
        summarizeMonth(rows, { monthlyIncome: null, limits: [] }, i ? comparedWith : month)
      );
      const spent = (s: typeof now, category: string) => s.categories.find((c) => c.category === category)?.spent ?? 0;
      const names = [...new Set([...now.categories, ...before.categories].map((c) => c.category))];
      const categories = names
        .map((category) => {
          const [a, b] = [spent(now, category), spent(before, category)];
          return { category, spent: a, spentBefore: b, change: roundMoney(a - b) };
        })
        .sort((a, b) => Math.abs(b.change) - Math.abs(a.change) || a.category.localeCompare(b.category));
      const difference = roundMoney(now.spent - before.spent);
      return {
        result: {
          month,
          comparedWith,
          ...([month, comparedWith].some((m) => inProgress(m, ctx)) ? { warning: `${ctx.today.slice(0, 7)} isn't over yet, so its total will still grow` } : {}),
          spent: now.spent,
          spentBefore: before.spent,
          change: difference,
          changePercent: percent(difference, before.spent),
          categories,
        },
        facts: [
          { label: monthLabel(month), value: money(now.spent, ctx) },
          { label: monthLabel(comparedWith), value: money(before.spent, ctx) },
          ...categories.filter((c) => c.change).slice(0, 4).map((c) => ({ label: c.category, value: change(c.change, ctx) })),
        ],
      };
    },
  }),

  spending_over_time: tool({
    description: "Total per month over up to 24 months, for everything or for one category, with the average and the highest and lowest month.",
    input: z.object({ fromMonth: monthArg.describe("YYYY-MM"), toMonth: monthArg.describe("YYYY-MM"), category: categoryArg.optional() }),
    label: ({ fromMonth, toMonth, category }) => `Followed ${category ? canonicalCategory(category) : "spending"} from ${monthLabel(fromMonth)} to ${monthLabel(toMonth)}`,
    async run({ fromMonth, toMonth, category }, ctx) {
      const months: string[] = [];
      for (let m = fromMonth; m <= toMonth && months.length <= 24; m = shiftMonth(m, 1)) months.push(m);
      if (months.length === 0) throw new ToolError("fromMonth has to be before toMonth");
      if (months.length > 24) throw new ToolError("Ask for 24 months at most");
      const rows = (await byMonth(ctx, fromMonth, toMonth)).filter((e) => sameCategory(e, category));
      const perMonth = months.map((month) => ({ month, spent: total(rows.filter((e) => e.date.startsWith(month))) }));
      const complete = perMonth.filter((m) => m.spent > 0 && !inProgress(m.month, ctx));
      const ranked = [...complete].sort((a, b) => b.spent - a.spent);
      const average = complete.length ? roundMoney(complete.reduce((s, m) => s + m.spent, 0) / complete.length) : null;
      return {
        result: {
          category: category ? canonicalCategory(category) : "all",
          months: perMonth,
          total: total(rows),
          averageOfCompleteMonths: average,
          highest: ranked[0] ?? null,
          lowest: ranked.at(-1) ?? null,
          monthsWithoutExpenses: perMonth.filter((m) => m.spent === 0).length,
        },
        facts: [
          ...perMonth.slice(-5).map((m) => ({ label: monthLabel(m.month), value: money(m.spent, ctx) })),
          ...(average === null ? [] : [{ label: "Average month", value: money(average, ctx) }]),
        ],
      };
    },
  }),

  find_expenses: tool({
    description: "Finds single payments by period, category, text in the note or category, or amount. Returns the count, the total, the newest and the largest of all matches, and lists some of them. Use it for the biggest expense or purchase, the last time something was bought, and how often.",
    input: z.object({
      from: dateArg.describe("First day, YYYY-MM-DD"),
      to: dateArg.describe("Last day, YYYY-MM-DD"),
      category: categoryArg.optional(),
      excludeCategory: categoryArg.optional().describe("Leaves out one category, as in “apart from rent”"),
      text: z.string().trim().min(1).max(60).optional().describe("A word to look for, such as a shop's name"),
      minAmount: z.number().positive().optional(),
      sortBy: z.enum(["largest", "newest"]).default("largest"),
      limit: z.number().int().min(1).max(20).default(10),
    }),
    label: ({ from, to, category, excludeCategory, text }) =>
      `Searched ${text ? `for “${text}” ` : category ? `${canonicalCategory(category)} ` : "expenses "}${excludeCategory ? `without ${canonicalCategory(excludeCategory)} ` : ""}from ${formatDate(from)} to ${formatDate(to)}`,
    async run({ from, to, category, excludeCategory, text, minAmount = 0, sortBy, limit }, ctx) {
      if (from > to) throw new ToolError("from has to be before to");
      const all = await ctx.data.expenses(from, to);
      const word = text?.toLowerCase();
      const found = all
        .filter((e) => sameCategory(e, category) && !(excludeCategory && sameCategory(e, excludeCategory)) && e.amount >= minAmount && (!word || `${e.note ?? ""} ${e.category}`.toLowerCase().includes(word)))
        .sort((a, b) => (sortBy === "largest" ? b.amount - a.amount : 0) || b.date.localeCompare(a.date));
      const shown = found.slice(0, limit);
      const brief = (e: Expense) => ({ date: e.date, category: canonicalCategory(e.category), amount: e.amount, note: e.note ?? "" });
      const best = (better: (a: Expense, b: Expense) => boolean) => found.reduce((a, b) => (better(b, a) ? b : a));
      return {
        result: {
          count: found.length,
          total: total(found),
          average: found.length ? roundMoney(total(found) / found.length) : null,
          // Both, whatever the order of the list: “the last one” was too easily answered with the largest.
          ...(found.length ? { newest: brief(best((a, b) => a.date > b.date)), largest: brief(best((a, b) => a.amount > b.amount)) } : {}),
          listSortedBy: sortBy,
          expenses: shown.map(brief),
          ...(found.length > shown.length ? { notShown: found.length - shown.length } : {}),
          ...(found.length === 0 ? { categoriesInThisPeriod: [...new Set(all.map((e) => canonicalCategory(e.category)))] } : {}),
          ...(found.length === 0 && word ? { similarNotes: similarNotes(word, all) } : {}),
        },
        facts: [
          { label: found.length === 1 ? "1 expense" : `${found.length} expenses`, value: money(total(found), ctx) },
          ...shown.slice(0, 5).map((e) => ({ label: `${e.note || e.category}, ${formatDate(e.date)}`, value: money(e.amount, ctx) })),
        ],
      };
    },
  }),

  savings_goals: tool({
    description: "Every savings goal: target, saved, what is missing, its date and how much it needs per month.",
    input: z.object({}),
    label: () => "Checked your savings goals",
    async run(_, ctx) {
      const goals = (await ctx.data.goals()).map((g) => ({ ...g, ...goalStatus(g, ctx.today) }));
      return {
        result: {
          goals: goals.map((g) => ({
            name: g.name,
            target: g.target,
            saved: g.saved,
            remaining: g.remaining,
            percentDone: g.percent,
            targetDate: g.targetDate,
            state: g.state,
            neededPerMonth: g.perMonth,
          })),
          neededPerMonthForAll: roundMoney(goals.reduce((s, g) => s + (g.perMonth ?? 0), 0)),
        },
        facts: goals.map((g) => ({ label: g.name, value: `${money(g.saved, ctx)} of ${money(g.target, ctx)}` })),
      };
    },
  }),

  forecast_month: tool({
    description: "What the current month will probably cost by its end, in total and per category, and which budgets will be passed. Based on the last three months.",
    input: z.object({}),
    label: (_, ctx) => `Estimated the rest of ${monthLabel(ctx.today.slice(0, 7))}`,
    async run(_, ctx) {
      const [rows, plan] = await Promise.all([ctx.data.expenses(historyStart(ctx.today), lastDay(ctx.today.slice(0, 7))), ctx.data.plan()]);
      const f = forecastMonth(rows, plan, ctx.today);
      return {
        result: { ...f, ...(f.basedOn.length === 0 ? { warning: "There is no earlier complete month, so this only counts what is already entered" } : {}) },
        facts: [
          { label: "Spent so far", value: money(f.spentSoFar, ctx) },
          { label: "Expected in total", value: money(f.expectedTotal, ctx) },
          ...(f.expectedLeft === null ? [] : [{ label: "Expected left", value: money(f.expectedLeft, ctx) }]),
          ...f.categories.filter((c) => c.expectedOverBudget).slice(0, 3).map((c) => ({ label: `${c.category} over budget`, value: money(c.expectedOverBudget!, ctx) })),
        ],
      };
    },
  }),

  check_affordability: tool({
    description: "Whether something can be paid from the money left over between now and the end of a month, with and without touching savings goals. Always use it for “can I afford” questions.",
    input: z.object({ amount: z.number().positive().max(1e12), byMonth: monthArg.optional().describe("YYYY-MM. Leave out for this month") }),
    label: ({ amount, byMonth: by }, ctx) => `Checked ${money(amount, ctx)} against what's left by ${monthLabel(by ?? ctx.today.slice(0, 7))}`,
    async run({ amount, byMonth: by }, ctx) {
      const month = by ?? ctx.today.slice(0, 7);
      if (month < ctx.today.slice(0, 7)) throw new ToolError("byMonth is in the past");
      if (month > shiftMonth(ctx.today.slice(0, 7), 23)) throw new ToolError("byMonth can be at most 23 months from now");
      const [rows, plan, goals] = await Promise.all([ctx.data.expenses(historyStart(ctx.today), lastDay(ctx.today.slice(0, 7))), ctx.data.plan(), ctx.data.goals()]);
      const a = affordability(rows, plan, goals, ctx.today, amount, month);
      return {
        result: a,
        facts:
          a.verdict === "unknown"
            ? [{ label: "Missing", value: a.missing }]
            : [
                { label: "Usually left per month", value: money(a.usuallyLeftPerMonth, ctx) },
                { label: `Left over by the end of ${monthLabel(a.byEndOf)}`, value: money(a.leftOverByThen, ctx) },
                { label: "Meant for your goals", value: money(a.neededForGoalsByThen, ctx) },
                { label: "Free to spend", value: money(a.freeByThen, ctx) },
              ],
      };
    },
  }),

  add_expense: tool({
    description: "Prepares a new expense for the user to confirm.",
    input: z.object({
      category: ownCategoryArg,
      amount: z.number().positive().describe("What the user said it cost. Never fill it in yourself"),
      note: z.string().trim().max(500).optional(),
      date: dateArg.optional().describe("YYYY-MM-DD. Leave out for today"),
      currency: z.string().optional().describe("Three letters. Only when it wasn't paid in the home currency"),
    }),
    label: () => "Prepared an expense",
    changes: ({ amount }) => amount,
    run: async ({ category, amount, note = "", date, currency }, ctx) =>
      propose({ type: "add_expense", expense: { category: await ownCategory(category, ctx), amount, note, date: date ?? ctx.today, currency: currency?.toUpperCase() ?? ctx.currency } }, (a) => {
        const { expense: e } = a as Extract<Action, { type: "add_expense" }>;
        const shown = formatShort(e.amount, e.currency);
        return {
          title: `Add ${shown} to ${e.category}`,
          button: "Add expense",
          done: `Added ${shown} to ${e.category}`,
          details: [{ label: "Date", value: formatDate(e.date!) }, ...(e.note ? [{ label: "Note", value: e.note }] : [])],
        };
      }),
  }),

  set_budget: tool({
    description: "Prepares a new monthly budget for one category, or a new amount for an existing one, for the user to confirm.",
    input: z.object({ category: ownCategoryArg, amount: z.number().positive() }),
    label: () => "Prepared a budget",
    changes: ({ amount }) => amount,
    async run({ category, amount }, ctx) {
      const name = await ownCategory(category, ctx);
      const now = (await ctx.data.plan()).limits.find((l) => l.category === name)?.amount;
      return propose({ type: "set_budget", category: name, amount, currency: ctx.currency }, (a) => {
        const shown = money((a as Extract<Action, { type: "set_budget" }>).amount, ctx);
        return {
          title: `Set the ${name} budget to ${shown}`,
          button: "Save budget",
          done: `The ${name} budget is now ${shown}`,
          details: [
            { label: "Now", value: now === undefined ? "No budget" : money(now, ctx) },
            { label: "New", value: `${shown} a month` },
          ],
        };
      });
    },
  }),

  add_to_goal: tool({
    description: "Prepares putting money into a savings goal, or taking it out with a negative amount, for the user to confirm.",
    input: z.object({ goal: z.string().trim().min(1).max(60).describe("The goal's name"), amount: z.number() }),
    label: () => "Prepared a goal",
    changes: ({ amount }) => amount,
    async run({ goal: wanted, amount }, ctx) {
      const goals = await ctx.data.goals();
      const word = wanted.toLowerCase();
      const exact = goals.filter((g) => g.name.toLowerCase() === word);
      const matches = exact.length ? exact : goals.filter((g) => g.name.toLowerCase().includes(word));
      if (matches.length !== 1) {
        throw new ToolError(`${matches.length ? "More than one goal has" : "No goal has"} this name. The goals are: ${goals.map((g) => g.name).join(", ") || "none"}`);
      }
      const goal = matches[0];
      if (goal.saved + amount < 0) throw new ToolError(`This goal only has ${goal.saved} in it`);
      return propose({ type: "add_to_goal", goalId: goal.id, amount, currency: ctx.currency }, (a) => {
        const { amount: n } = a as Extract<Action, { type: "add_to_goal" }>;
        const shown = money(Math.abs(n), ctx);
        return {
          title: n > 0 ? `Put ${shown} into ${goal.name}` : `Take ${shown} out of ${goal.name}`,
          button: n > 0 ? "Put aside" : "Take out",
          done: n > 0 ? `Put ${shown} into ${goal.name}` : `Took ${shown} out of ${goal.name}`,
          details: [
            { label: "Saved now", value: money(goal.saved, ctx) },
            { label: "Saved after", value: money(roundMoney(goal.saved + n), ctx) },
          ],
        };
      });
    },
  }),
};

export const TOOL_SPECS: ToolSpec[] = Object.entries(TOOLS).map(([name, t]) => {
  const parameters: Record<string, unknown> = { ...z.toJSONSchema(t.input, { io: "input" }) };
  delete parameters.$schema;
  return { name, description: t.description, parameters };
});
