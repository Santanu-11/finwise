import { describe, expect, it } from "vitest";
import { affordability, forecastMonth, usualMonths } from "@/lib/forecast";

const e = (date: string, category: string, amount: number) => ({ date, category, amount });
const month = (m: string, food: number) => [e(`${m}-01`, "Rent", 10000), e(`${m}-05`, "Food", food), e(`${m}-25`, "Food", food)];
const history = [...month("2026-09", 1000), ...month("2026-10", 1000), ...month("2026-11", 4000)];
const plan = { monthlyIncome: 30000, limits: [{ category: "Food", amount: 2500 }] };
const goal = (over: object) => ({ id: "1", name: "Trip", target: 12000, saved: 0, targetDate: null, ...over });

describe("usualMonths", () => {
  it("uses the last three complete months", () => expect(usualMonths([...month("2026-08", 1), ...history], "2026-12-10")).toEqual(["2026-09", "2026-10", "2026-11"]));
  it("leaves out the month somebody started in, when it is only the end of it", () =>
    expect(usualMonths([e("2026-10-25", "Food", 5), ...month("2026-11", 1)], "2026-12-10")).toEqual(["2026-11"]));
});

describe("forecastMonth", () => {
  it("adds what usually comes after today, so rent on the first isn't counted twice", () => {
    const f = forecastMonth([...history, e("2026-12-01", "Rent", 10000), e("2026-12-05", "Food", 1500)], plan, "2026-12-10");
    expect(f).toMatchObject({ spentSoFar: 11500, expectedTotal: 13500, expectedLeft: 16500 });
    expect(f.categories).toEqual([
      { category: "Rent", spentSoFar: 10000, expectedTotal: 10000, budget: null, expectedOverBudget: null },
      { category: "Food", spentSoFar: 1500, expectedTotal: 3500, budget: 2500, expectedOverBudget: 1000 },
    ]);
  });
  it("counts expenses entered for later days, but not on top of the usual ones", () => {
    expect(forecastMonth([...history, e("2026-12-28", "Food", 9000)], { ...plan, limits: [] }, "2026-12-10").expectedTotal).toBe(9000);
  });
  it("works without any history", () => {
    expect(forecastMonth([e("2026-12-05", "Food", 100)], plan, "2026-12-10")).toMatchObject({ basedOn: [], expectedTotal: 100 });
  });
});

describe("affordability", () => {
  // Usually 14,000 is spent, so 16,000 is left. December is over on the 31st with nothing spent.
  const check = (amount: number, by: string, goals = [goal({})]) => affordability(history, plan, goals, "2026-12-31", amount, by);
  it("adds up what is left until then", () => {
    expect(check(62000, "2027-02")).toMatchObject({ verdict: "yes", leftOverByThen: 62000, freeByThen: 62000, shortBy: 0 });
    expect(check(62001, "2027-02")).toMatchObject({ verdict: "no", shortBy: 1, earliestMonthWithoutTouchingGoals: "2027-03" });
  });
  it("keeps the money for goals apart, and never more than they still need", () => {
    const goals = [goal({ target: 6000, targetDate: "2027-02-28" }), goal({ saved: 12000, targetDate: "2027-02-28" })];
    expect(check(58000, "2027-02", goals)).toMatchObject({ verdict: "only with money meant for goals", neededForGoalsByThen: 6000, freeByThen: 56000 });
  });
  it("says what is missing instead of guessing", () => {
    expect(affordability(history, { monthlyIncome: null, limits: [] }, [], "2026-12-31", 1, "2026-12")).toEqual({ verdict: "unknown", missing: "monthly income" });
    expect(affordability([], plan, [], "2026-12-31", 1, "2026-12")).toMatchObject({ verdict: "unknown" });
  });
  it("finds no month when more is spent than earned", () => {
    expect(affordability(history, { ...plan, monthlyIncome: 9000 }, [], "2026-12-31", 50000, "2027-02")).toMatchObject({ verdict: "no", earliestMonthWithoutTouchingGoals: null });
  });
});
