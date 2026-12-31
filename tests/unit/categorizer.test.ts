import { describe, expect, it } from "vitest";
import check from "@/ml/check.json";
import { predict, suggestCategories } from "@/lib/categorizer";
import { wordsOf } from "@/lib/categorizer/features";
import { CATEGORIES } from "@/lib/categories";
import { readExpenses } from "@/lib/csv";
import model from "@/lib/categorizer/model.json";

describe("the category model", () => {
  it("gives the same answers here as in Python", () => {
    for (const { text, category, confidence } of check) {
      const own = predict(text);
      if (!own) expect(wordsOf(text)).toEqual([]);
      else expect([text, own.category, Math.abs(own.confidence - confidence) < 0.001]).toEqual([text, category, true]);
    }
  });
  it("knows the app's categories", () => expect(model.categories).toEqual(CATEGORIES));
  it("sees the name and not the wrapping", () => {
    expect(wordsOf("UPI/DR/123456789012/SRI BALAJI MEDICALS/HDFC/sribalaji@ybl/Payment")).toEqual(["sri", "balaji", "medicals"]);
    expect(wordsOf("UPI-Café-rohan.830@ybl-AXIS-363842005-UPI")).toEqual(["cafe"]);
    expect(wordsOf("UPI/32415/PAYTM")).toEqual([]);
  });
  it("suggests only when it is sure, and prefers what the user chose before", () => {
    const earlier = [{ note: "UPI/991/CAMPUS STORE/ybl", category: "Food" }, { note: "campus store", category: "Education" }];
    expect(suggestCategories(["UPI/12/SRI BALAJI MEDICALS/HDFC", "Campus Store", "UPI/32415", "Viraj", ""], earlier)).toEqual([
      { category: "Health", from: "model" },
      { category: "Food", from: "you" },
      null,
      null,
      null,
    ]);
  });
});

describe("readExpenses with suggestions", () => {
  it("only fills in what is missing, and reads a bank's own column name", () => {
    const rows = [{ Amount: "10", Narration: "Swiggy" }, { Amount: "20", Narration: "Swiggy", Category: "Travel" }, { Amount: "30", Narration: "zzz" }];
    const read = readExpenses(rows, "INR", undefined, new Map([["Swiggy", "Food"]]));
    expect(read.rows.map((r) => [r.category, r.note])).toEqual([["Food", "Swiggy"], ["Travel", "Swiggy"], ["Other", "zzz"]]);
    expect(read.uncategorized).toEqual(["Swiggy", "zzz"]);
  });
});
