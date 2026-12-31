import { expect, it } from "vitest";
import { addDays, isRealDate, monthKey, shiftMonth, weekStart } from "@/lib/dates";
import { rateOn } from "@/lib/rates";

it("only accepts days that exist", () => {
  expect(isRealDate("2028-02-29")).toBe(true);
  expect(isRealDate("2026-02-29")).toBe(false);
  expect(isRealDate("2026-13-45")).toBe(false);
});

it("moves across months, years and weeks", () => {
  expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(weekStart("2026-12-27")).toBe("2026-12-21"); // a Sunday
  expect(weekStart("2026-12-28")).toBe("2026-12-28"); // a Monday
  expect(monthKey("2026-12-31T23:59:59Z")).toBe("2026-12");
});

it("uses the last rate before weekends and holidays", () => {
  const rates = [{ date: "2026-12-24", rate: 1 }, { date: "2026-12-25", rate: 2 }, { date: "2026-12-28", rate: 3 }];
  expect(rateOn(rates, "2026-12-27")?.rate).toBe(2);
  expect(rateOn(rates, "2027-01-01")?.rate).toBe(3);
  expect(rateOn([], "2026-12-27")).toBeNull();
});
