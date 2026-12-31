import { canonicalCategory } from "./categories";

// Bright enough for the light and the dark theme. Never used behind text.
const COLORS: Record<string, string> = {
  Food: "#e0218a",
  Groceries: "#86b01f",
  Transport: "#00a3bf",
  Bills: "#f5a800",
  Rent: "#8a79dc",
  Shopping: "#f0682b",
  Health: "#23b07f",
  Entertainment: "#bf52cf",
  Education: "#3f83dd",
  Travel: "#ad7a42",
  Other: "#809398",
};
const EXTRA = ["#d9576f", "#4fa3a5", "#a3892b", "#6f8fcf", "#c77bb0"];

/** Each category keeps its color everywhere, also the ones that users make up. */
export function categoryColor(category: string) {
  const name = canonicalCategory(category);
  const sum = [...name].reduce((n, c) => n + c.charCodeAt(0), 0);
  return COLORS[name] ?? EXTRA[sum % EXTRA.length];
}
