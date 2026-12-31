import { categoryColor } from "@/lib/categoryColor";
import type { Stream } from "./River";

// A made-up month for visitors who don't have an account yet.
export const EXAMPLE_INCOME = 60000;

export function exampleStreams(eatingOut: number): Stream[] {
  const fixed: [string, number][] = [
    ["Rent", 18000],
    ["Groceries", 5600],
    ["Bills", 3400],
    ["Transport", 2300],
    ["Shopping", 3800],
  ];
  const spent = fixed.reduce((sum, [, n]) => sum + n, eatingOut);
  return [
    { name: "Rent", amount: 18000, color: categoryColor("Rent") },
    { name: "Eating out", amount: eatingOut, color: categoryColor("Food") },
    ...fixed.slice(1).map(([name, amount]) => ({ name, amount, color: categoryColor(name) })),
    { name: "Yours to keep", amount: EXAMPLE_INCOME - spent, color: "var(--ink)" },
  ];
}
