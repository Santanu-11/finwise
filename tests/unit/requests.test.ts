import { describe, expect, it, vi } from "vitest";
import { newId, requestIds } from "@/lib/client";
import { safeMessage } from "@/lib/errors";
import { feedbackSchema } from "@/lib/validation";

vi.mock("next-auth/react", () => ({ signOut: () => {} }));

describe("request ids", () => {
  it("stay the same until the content changes or it worked", () => {
    const ids = requestIds();
    const first = ids.of({ amount: 1 });
    expect(ids.of({ amount: 1 })).toBe(first);
    expect(ids.of({ amount: 2 })).not.toBe(first);
    const again = ids.of({ amount: 2 });
    ids.done();
    expect(ids.of({ amount: 2 })).not.toBe(again);
  });
  it("are valid", () => expect(feedbackSchema.safeParse({ kind: "idea", id: newId(), message: "More" }).success).toBe(true));
});

describe("safeMessage", () => {
  it("keeps what broke and leaves out what was typed", () => {
    const err = Object.assign(new Error('invalid input for "Asha Rao" from asha@example.com at 4521'), { code: "22P02" });
    expect(safeMessage(err)).toBe("Error 22P02: invalid input for … from … at #");
    expect(safeMessage(undefined)).toContain("Error");
  });
});
