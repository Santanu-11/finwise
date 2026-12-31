import type { Currency } from "./currency";

export type Expense = {
  id: string;
  category: string;
  /** In the user's home currency. */
  amount: number;
  note?: string;
  date: string; // YYYY-MM-DD
  /** What was really paid, when that was in another currency. One unit is worth `rate` at home. */
  source?: { amount: number; currency: Currency; rate: number };
  /** Sent back when saving a change, to notice that somebody else changed it first. */
  version?: number;
};

/** What was spent on one category in one month. `date` is the first day of that month. */
export type SpendingTotal = { category: string; amount: number; date: string; count: number };

export type ExpenseInput = {
  category: string;
  amount: number;
  note?: string;
  date?: string; // YYYY-MM-DD
  currency?: Currency;
};

export type BudgetLimit = { category: string; amount: number };

/** Income and category limits. They repeat every month. */
export type BudgetPlan = {
  monthlyIncome: number | null;
  limits: BudgetLimit[];
  version?: number;
};

export type Goal = {
  id: string;
  name: string;
  target: number;
  saved: number;
  targetDate: string | null; // YYYY-MM-DD
  version?: number;
};

export type Settings = {
  email: string;
  isDemo: boolean;
  isAdmin: boolean;
  emailVerified: boolean;
  hasPassword: boolean;
  currency: Currency;
  weeklyDigest: boolean;
  /** False when the server has no way to send email. */
  emailAvailable: boolean;
};

export type AnalysisResult = {
  summary: string;
  observations: string[];
  savingsSuggestions: string[];
  budgetAdvice: string[];
};
