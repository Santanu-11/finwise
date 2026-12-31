import { describe, expect, it } from "vitest";
import { formatMoney, formatShort, roundMoney, switchCurrency, toHome, type MoneyView } from "@/lib/currency";

const rupees: MoneyView = { currency: "INR", conversions: {} };

describe("switchCurrency", () => {
  it("shows old amounts at the chosen rate", () => {
    const view = switchCurrency(rupees, "USD", 0.0125);
    expect(toHome(8000, "INR", view)).toBe(100);
    expect(toHome(50, "USD", view)).toBe(50);
  });

  it("gives back the exact old amounts after switching back", () => {
    const back = switchCurrency(switchCurrency(rupees, "USD", 0.0119), "INR", 84);
    expect(back.currency).toBe("INR");
    expect(toHome(1234.56, "INR", back)).toBe(1234.56);
    expect(toHome(10, "USD", back)).toBe(840);
  });

  it("chains the rates over several switches", () => {
    const view = switchCurrency(switchCurrency(rupees, "USD", 0.01), "EUR", 0.9);
    expect(toHome(10000, "INR", view)).toBe(90);
    expect(toHome(100, "USD", view)).toBe(90);
  });

  it("refuses to guess when a rate is missing", () => {
    expect(() => toHome(1, "GBP", rupees)).toThrow();
  });
});

describe("formatting", () => {
  it("groups rupees the Indian way", () => {
    expect(formatMoney(150000, "INR")).toBe("₹1,50,000.00");
    expect(formatShort(150000, "INR")).toBe("₹1,50,000");
    expect(formatShort(99.5, "INR")).toBe("₹99.50");
  });
  it("follows each currency's own decimals", () => {
    expect(formatMoney(1500, "USD")).toBe("$1,500.00");
    expect(formatMoney(1500, "JPY")).toBe("¥1,500");
  });
  it("removes floating point leftovers", () => expect(roundMoney(0.1 + 0.2)).toBe(0.3));
});
