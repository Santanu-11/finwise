export const CATEGORIES = [
  "Food",
  "Groceries",
  "Transport",
  "Bills",
  "Rent",
  "Shopping",
  "Health",
  "Entertainment",
  "Education",
  "Travel",
  "Other",
];

/** "food " and "FOOD" both become "Food", so spending always matches its budget. */
export function canonicalCategory(value: string) {
  const name = value.trim().replace(/\s+/g, " ");
  const known = CATEGORIES.find((c) => c.toLowerCase() === name.toLowerCase());
  return known ?? name.charAt(0).toUpperCase() + name.slice(1);
}
