import { describe, expect, it } from "vitest";
import { parseAmount, parseDate, readExpenses } from "@/lib/csv";

describe("parseAmount", () => {
  it.each([
    ["250", 250],
    ["15,000", 15000],
    ["1,50,000.50", 150000.5],
    ["₹ 250", 250],
    ["Rs. 99/-", 99],
    ["INR 1,200", 1200],
  ])("reads %s", (text, amount) => expect(parseAmount(text)).toBe(amount));

  it.each(["abc", "12,5", "-5", "$20", "1.2.3", ""])("refuses %s", (text) => expect(parseAmount(text)).toBeNull());

  it("only accepts the sign of the row's own currency", () => {
    expect(parseAmount("$20.50", "USD")).toBe(20.5);
    expect(parseAmount("₹20", "USD")).toBeNull();
  });
});

describe("parseDate", () => {
  it.each([
    ["2026-12-03", "2026-12-03"],
    ["15/12/2026", "2026-12-15"],
    ["3-1-26", "2026-01-03"],
    ["5 Nov 2026", "2026-11-05"],
    ["Nov 5, 2026", "2026-11-05"],
  ])("reads %s", (text, date) => expect(parseDate(text, "DMY")).toBe(date));

  it("refuses days that don't exist", () => {
    expect(parseDate("31/02/2026", "DMY")).toBeNull();
    expect(parseDate("29/02/2027", "DMY")).toBeNull();
    expect(parseDate("soon", "DMY")).toBeNull();
  });
});

describe("readExpenses", () => {
  it("keeps good rows and explains bad ones by their line", () => {
    const result = readExpenses([
      { Category: "food", Amount: "15,000", Date: "15/12/2026" },
      { Category: "Food", Amount: "abc", Date: "15/12/2026" },
      { Category: "", Amount: "", Date: "" },
      { Category: "", Amount: "20", Date: "" },
    ]);
    expect(result.rows).toEqual([
      { category: "Food", amount: 15000, note: "", date: "2026-12-15" },
      { category: "Other", amount: 20, note: "", date: undefined },
    ]);
    expect(result.problems.map((p) => p.line)).toEqual([3]);
    expect(result.undated).toBe(1);
  });

  it("uses one clear date to decide the order for the whole file", () => {
    const result = readExpenses([
      { amount: "1", date: "03/04/2026" },
      { amount: "1", date: "12/25/2026" },
    ]);
    expect(result.dateOrder).toBe("MDY");
    expect(result.ambiguousDates).toBe(false);
    expect(result.rows[0].date).toBe("2026-03-04");
  });

  it("asks when the order can't be known, and reads the day first until then", () => {
    const rows = [{ amount: "1", date: "03/04/2026" }];
    expect(readExpenses(rows)).toMatchObject({ ambiguousDates: true, rows: [{ date: "2026-04-03" }] });
    expect(readExpenses(rows, "INR", "MDY").rows[0].date).toBe("2026-03-04");
  });

  it("keeps the currency of foreign rows", () => {
    const result = readExpenses([
      { amount: "$20", currency: "usd" },
      { amount: "20", currency: "INR" },
      { amount: "20", currency: "XXX" },
    ]);
    expect(result.rows.map((r) => r.currency)).toEqual(["USD", undefined]);
    expect(result.problems[0].reason).toContain("XXX");
  });
});
