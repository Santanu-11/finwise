import { describe, expect, it } from "vitest";
import { buildDigest } from "@/lib/digest";

const expense = (date: string, amount: number, category = "Food") => ({ id: date, category, amount, date });
const build = (over: object = {}) =>
  buildDigest({
    expenses: [expense("2026-12-21", 700), expense("2026-12-27", 300, "Bills"), expense("2026-12-28", 9999), expense("2026-12-20", 400)],
    plan: { monthlyIncome: null, limits: [{ category: "Food", amount: 1000 }] },
    goals: [{ id: "1", name: "<b>Trip</b>", target: 1000, saved: 500, targetDate: null }],
    currency: "INR",
    today: "2026-12-28",
    dashboardUrl: "http://x/dashboard",
    unsubscribeUrl: "http://x/unsubscribe?token=a&b",
    ...over,
  });

describe("buildDigest", () => {
  it("covers last Monday to Sunday and compares it with the week before", () => {
    const d = build();
    expect(d.subject).toBe("Your week in money: 21 Dec to 27 Dec");
    expect(d.text).toContain("You spent ₹1,000 from 21 Dec to 27 Dec, ₹600 more than the week before.");
    expect(d.text).toContain("- Food: ₹700\n- Bills: ₹300");
  });
  it("never puts user text into the HTML unescaped", () => {
    expect(build().html).not.toContain("<b>Trip");
    expect(build().html).toContain("&#60;b&#62;Trip");
  });
  it("says when there is nothing to report", () => {
    const d = build({ expenses: [] });
    expect(d.hasExpenses).toBe(false);
    expect(d.text).toContain("You didn't record any expenses");
  });
});
