import { summarizeMonth } from "./budget";
import { canonicalCategory } from "./categories";
import { formatShort, roundMoney } from "./currency";
import { addDays, monthLabel, weekStart } from "./dates";
import { goalStatus } from "./goals";
import { escapeHtml, mailButton, mailLayout } from "./mail";
import type { BudgetPlan, Expense, Goal } from "./types";

type DigestInput = {
  expenses: Expense[];
  plan: BudgetPlan;
  goals: Goal[];
  currency: string;
  today: string;
  dashboardUrl: string;
  unsubscribeUrl: string;
};

const day = (date: string) =>
  new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** The Monday of the last full week. */
export const digestWeek = (today: string) => addDays(weekStart(today), -7);

/** Summarizes the last full week, Monday to Sunday. */
export function buildDigest({ expenses, plan, goals, currency, today, dashboardUrl, unsubscribeUrl }: DigestInput) {
  const money = (n: number) => formatShort(n, currency);
  const start = digestWeek(today);
  const between = (from: string) => expenses.filter((e) => e.date >= from && e.date < addDays(from, 7));
  const total = (list: Expense[]) => roundMoney(list.reduce((sum, e) => sum + e.amount, 0));

  const week = between(start);
  const spent = total(week);
  const before = total(between(addDays(start, -7)));
  const range = `${day(start)} to ${day(addDays(start, 6))}`;

  const change = roundMoney(spent - before);
  const headline =
    week.length === 0
      ? `You didn't record any expenses from ${range}.`
      : `You spent ${money(spent)} from ${range}` +
        (before === 0 ? "." : change === 0 ? ", the same as the week before." : `, ${money(Math.abs(change))} ${change > 0 ? "more" : "less"} than the week before.`);

  const byCategory = new Map<string, number>();
  for (const e of week) {
    const c = canonicalCategory(e.category);
    byCategory.set(c, roundMoney((byCategory.get(c) ?? 0) + e.amount));
  }
  const categories = [...byCategory].sort((a, b) => b[1] - a[1]).map(([name, n]) => [name, money(n)]);

  // The month that the reported week ended in, so a digest on the 1st isn't empty.
  const month = summarizeMonth(expenses, plan, addDays(start, 6).slice(0, 7));
  const budgets = month.categories
    .filter((c) => c.limit !== null && c.spent >= c.limit * 0.8)
    .map((c) => [
      c.category,
      c.spent > c.limit! ? `${money(roundMoney(c.spent - c.limit!))} over budget` : `${money(roundMoney(c.limit! - c.spent))} left of ${money(c.limit!)}`,
    ]);

  const goalRows = goals.map((g) => {
    const s = goalStatus(g, today);
    const next = s.state === "done" ? "reached" : s.perMonth ? `${s.percent}%, ${money(s.perMonth)} a month to finish in time` : `${s.percent}%, ${money(s.remaining)} to go`;
    return [g.name, next];
  });

  const sections = [
    { title: "Where it went", rows: categories },
    { title: `Budgets to watch in ${monthLabel(month.month)}`, rows: budgets },
    { title: "Savings goals", rows: goalRows },
  ].filter((s) => s.rows.length > 0);

  const html = mailLayout(
    "Your week in money",
    `<p>${escapeHtml(headline)}</p>` +
      sections
        .map(
          (s) =>
            `<h2 style="margin:24px 0 8px;font-size:16px;color:#0f172a">${s.title}</h2><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:14px">` +
            s.rows
              .map(
                ([name, value]) =>
                  `<tr><td style="padding:8px 8px 8px 0;border-top:1px solid #e2e8f0">${escapeHtml(name)}</td><td style="padding:8px 0;border-top:1px solid #e2e8f0;text-align:right;color:#0f172a">${escapeHtml(value)}</td></tr>`
              )
              .join("") +
            "</table>"
        )
        .join("") +
      mailButton(dashboardUrl, "Open dashboard"),
    `You get this because you turned on the weekly digest. <a href="${escapeHtml(unsubscribeUrl)}" style="color:#64748b">Turn it off</a>`
  );
  const text = [
    headline,
    ...sections.map((s) => `${s.title}\n${s.rows.map(([name, value]) => `- ${name}: ${value}`).join("\n")}`),
    `Open dashboard: ${dashboardUrl}`,
    `Turn off the weekly digest: ${unsubscribeUrl}`,
  ].join("\n\n");

  return { subject: `Your week in money: ${range}`, html, text, hasExpenses: week.length > 0 || before > 0 };
}
