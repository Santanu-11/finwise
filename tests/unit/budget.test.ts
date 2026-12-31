import { describe, expect, it } from "vitest";
import { summarizeMonth } from "@/lib/budget";

const plan = { monthlyIncome: 50000, limits: [{ category: "Food", amount: 1000 }, { category: "Rent", amount: 15000 }] };

describe("summarizeMonth", () => {
  it("adds up one month and matches spending to budgets", () => {
    const s = summarizeMonth(
      [
        { category: "food", amount: 600.1, date: "2026-12-01" },
        { category: "Food", amount: 500.2, date: "2026-12-31" },
        { category: "Travel", amount: 200, date: "2026-12-05" },
        { category: "Food", amount: 999, date: "2026-11-30" },
      ],
      plan,
      "2026-12"
    );
    expect(s).toMatchObject({ spent: 1300.3, budgeted: 16000, left: 48699.7 });
    expect(s.categories.map((c) => [c.category, c.spent, c.limit])).toEqual([
      ["Food", 1100.3, 1000],
      ["Rent", 0, 15000],
      ["Travel", 200, null],
    ]);
  });

  it("tells unset apart from zero", () => {
    expect(summarizeMonth([], { monthlyIncome: null, limits: [] }, "2026-12")).toMatchObject({ budgeted: null, left: null, spent: 0 });
  });
});
