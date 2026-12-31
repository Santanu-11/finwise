import { describe, expect, it } from "vitest";
import { goalStatus } from "@/lib/goals";

const goal = (over: object) => ({ id: "1", name: "Trip", target: 12000, saved: 0, targetDate: null, ...over });

describe("goalStatus", () => {
  it("spreads what is missing over the months that are left", () => {
    expect(goalStatus(goal({ targetDate: "2027-12-31" }), "2026-12-27").perMonth).toBe(1000);
    expect(goalStatus(goal({ targetDate: "2026-12-31" }), "2026-12-27").perMonth).toBe(12000);
  });
  it("rounds up, so the goal is really reached", () => {
    expect(goalStatus(goal({ target: 100, targetDate: "2027-03-31" }), "2026-12-01").perMonth).toBe(33.34);
  });
  it("knows finished and late goals", () => {
    expect(goalStatus(goal({ saved: 12500, targetDate: "2026-01-01" }), "2026-12-27").state).toBe("done");
    expect(goalStatus(goal({ targetDate: "2026-12-26" }), "2026-12-27").state).toBe("overdue");
    expect(goalStatus(goal({ targetDate: "2026-12-27" }), "2026-12-27").state).toBe("active");
  });
  it("never shows 100% too early", () => expect(goalStatus(goal({ saved: 11999 }), "2026-12-27").percent).toBe(99));
});
