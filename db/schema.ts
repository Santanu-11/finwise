import { boolean, date, index, integer, jsonb, numeric, pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import type { Span } from "@/lib/aiSpan";
import type { AnalysisResult, BudgetLimit } from "@/lib/types";

// After changing a table here, run `npm run db:generate` and then `npm run db:migrate`.

const id = () => uuid().primaryKey().defaultRandom();
const money = () => numeric({ precision: 18, scale: 2, mode: "number" });
const moment = () => timestamp({ withTimezone: true });
const createdAt = () => moment().notNull().defaultNow();
/** Goes up with every change. Saving an older version is refused, so two open tabs can't overwrite each other. */
const version = () => integer().notNull().default(0);

export const users = pgTable("users", {
  id: id(),
  name: text(),
  email: text().notNull().unique(), // always lower case
  password: text(), // a bcrypt hash; empty for accounts that only use Google
  // Raised to sign out every existing session of this user.
  sessionVersion: integer().notNull().default(0),
  emailVerified: moment(),
  // True until a new sign-up confirms its email. Stays false when no email service is set up.
  mustVerifyEmail: boolean().notNull().default(false),
  // See MoneyView in lib/currency.ts.
  currency: text().notNull().default("INR"),
  conversions: jsonb().$type<Record<string, number>>().notNull().default({}),
  weeklyDigest: boolean().notNull().default(false),
  lastDigestWeek: date(), // Monday of the last week that was reported
  createdAt: createdAt(),
});

const userId = () =>
  uuid()
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });

export const expenses = pgTable(
  "expenses",
  {
    id: id(),
    userId: userId(),
    category: text().notNull(),
    amount: money().notNull(),
    // The home currency at the time of saving, which `amount` is in.
    currency: text().notNull(),
    // Only for expenses paid in another currency: amount × rate = the amount above.
    original: jsonb().$type<{ amount: number; currency: string; rate: number }>(),
    note: text().notNull().default(""),
    date: date().notNull(),
    version: version(),
    createdAt: createdAt(),
  },
  // In the order of the list, so the latest rows are found without sorting all of them.
  (t) => [index("expenses_latest").on(t.userId, t.date.desc().nullsFirst(), t.createdAt.desc().nullsFirst(), t.id.desc().nullsFirst())]
);

// One row per user. Income and limits repeat every month.
export const budgets = pgTable("budgets", {
  userId: userId().primaryKey(),
  currency: text().notNull(), // of every amount below
  monthlyIncome: money(),
  limits: jsonb().$type<BudgetLimit[]>().notNull(),
  version: version(),
});

export const goals = pgTable(
  "goals",
  {
    id: id(),
    userId: userId(),
    name: text().notNull(),
    currency: text().notNull(), // of target and saved
    target: money().notNull(),
    saved: money().notNull().default(0),
    targetDate: date(),
    version: version(),
    lastRequest: uuid(), // the latest payment into it, so sending that one again changes nothing
    createdAt: createdAt(),
  },
  (t) => [index().on(t.userId)]
);

// AI answers. The checksum covers everything the answer was based on.
export const analyses = pgTable(
  "analyses",
  {
    userId: userId(),
    month: text().notNull(), // for example "2026-12"
    checksum: text().notNull(),
    result: jsonb().$type<AnalysisResult>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.month, t.checksum] })]
);

// What happened during each AI request: steps, tokens, cost and errors. Never what was said.
export const aiRuns = pgTable(
  "ai_runs",
  {
    id: id(),
    userId: userId(),
    feature: text({ enum: ["ask", "insights"] }).notNull(),
    status: text({ enum: ["done", "failed", "stopped"] }).notNull(),
    model: text().notNull(), // the one that finished
    fellBack: boolean().notNull(), // true when the backup model had to take over
    steps: integer().notNull(),
    inputTokens: integer().notNull(),
    outputTokens: integer().notNull(),
    costUsd: numeric({ precision: 12, scale: 6, mode: "number" }), // empty when the model's price isn't known
    ms: integer().notNull(),
    unsupported: integer().notNull(), // amounts in the answer that aren't in the data
    corrections: integer().notNull(), // times the model had to write its answer again
    error: text(),
    spans: jsonb().$type<Span[]>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.userId, t.createdAt), index().on(t.createdAt)]
);

// What people think of an answer, or of the app.
export const feedback = pgTable(
  "feedback",
  {
    id: uuid().primaryKey(),
    userId: userId(),
    kind: text({ enum: ["answer", "problem", "idea", "other"] }).notNull(),
    helpful: boolean(), // only for an answer
    reason: text({ enum: ["wrong", "unanswered", "unclear", "other"] }),
    message: text().notNull().default(""),
    // Only when the user chose to share them.
    question: text(),
    answer: text(),
    model: text(),
    tools: jsonb().$type<string[]>(),
    done: boolean().notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.createdAt), index().on(t.userId)]
);

// Crashes, counted per kind. Holds no names, values or ids.
export const appErrors = pgTable("app_errors", {
  key: text().primaryKey(),
  place: text().notNull(), // for example "POST /api/expenses"
  message: text().notNull(),
  count: integer().notNull().default(1),
  firstSeen: createdAt(),
  lastSeen: createdAt(),
});

// One-time links sent by email. Only a hash is stored, so a leaked database holds no usable links.
export const authTokens = pgTable(
  "auth_tokens",
  {
    hash: text().primaryKey(),
    userId: userId(),
    kind: text({ enum: ["verify", "reset"] }).notNull(),
    expiresAt: moment().notNull(),
  },
  (t) => [unique().on(t.userId, t.kind)] // a new link replaces the old one
);

export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text().primaryKey(), // "<what>:<who>:<window>"
    count: integer().notNull(),
    expiresAt: moment().notNull(),
  },
  (t) => [index().on(t.expiresAt)]
);

export type User = typeof users.$inferSelect;
export type StoredExpense = typeof expenses.$inferSelect;
export type StoredGoal = typeof goals.$inferSelect;
