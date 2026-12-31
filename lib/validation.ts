import { z } from "zod";
import { canonicalCategory } from "./categories";
import { CURRENCY_CODES, roundMoney } from "./currency";
import { isRealDate } from "./dates";

export const MAX_AMOUNT = 1_000_000_000_000;

const amountOf = (what: string) =>
  z
    .number({ error: `Enter a valid ${what}` })
    .max(MAX_AMOUNT, `The ${what} is too large`)
    .transform(roundMoney)
    .refine((n) => n > 0, `The ${what} must be more than 0`);
const amount = amountOf("amount");

const category = z
  .string({ error: "Choose a category" })
  .trim()
  .min(2, "Category must be at least 2 characters")
  .max(40, "Category must be 40 characters or fewer")
  .transform(canonicalCategory);

/** An empty date becomes undefined. */
const optionalDate = z
  .string()
  .nullish()
  .transform((d) => d || undefined)
  .refine((d) => d === undefined || isRealDate(d), "Enter a valid date");

export const currencySchema = z.enum(CURRENCY_CODES, { error: "Choose a currency from the list" });
const rate = z.number({ error: "Enter a valid exchange rate" }).positive("The exchange rate must be more than 0").max(1e9, "The exchange rate is too large");

/** Made by the browser for every new thing. The same one again means the same thing again. */
export const requestSchema = z.object({ request: z.uuid("The request is damaged").optional() });
/** The version a change is based on. */
export const versionSchema = z.object({ version: z.number().int().optional() });

export const expenseSchema = z.object({
  category,
  amount,
  note: z.string().trim().max(500, "Note must be 500 characters or fewer").optional(),
  date: optionalDate, // empty means "today"
  currency: currencySchema.optional(), // empty means the home currency
  rate: rate.optional(), // empty means "look it up"
});
export type ParsedExpense = z.infer<typeof expenseSchema>;

export const importSchema = requestSchema.extend({
  rows: z.array(z.unknown()).min(1, "There are no rows to import").max(2000, "Import up to 2,000 rows at a time"),
});

export const budgetSchema = z.object({
  monthlyIncome: amountOf("income").nullable(),
  limits: z
    .array(z.object({ category, amount }))
    .max(50, "You can set up to 50 budgets")
    .refine(
      (rows) => new Set(rows.map((r) => r.category)).size === rows.length,
      "Each category can only have one budget"
    ),
});

export const goalSchema = z.object({
  name: z.string({ error: "Give the goal a name" }).trim().min(2, "The name must be at least 2 characters").max(60, "The name must be 60 characters or fewer"),
  target: amountOf("target"),
  targetDate: optionalDate,
});
export const newGoalSchema = goalSchema.extend({
  saved: z.number({ error: "Enter a valid amount" }).min(0, "The amount saved can't be negative").max(MAX_AMOUNT, "The amount is too large").transform(roundMoney).default(0),
});
/** Negative amounts take money out. */
export const contributionSchema = z.object({
  amount: z
    .number({ error: "Enter a valid amount" })
    .min(-MAX_AMOUNT, "The amount is too large")
    .max(MAX_AMOUNT, "The amount is too large")
    .transform(roundMoney)
    .refine((n) => n !== 0, "Enter an amount"),
});

export const currencyChangeSchema = z.object({ currency: currencySchema, rate });

const shortText = (max: number) => z.string().trim().max(max, `Keep it under ${max.toLocaleString("en-IN")} characters`);
export const feedbackSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("answer"),
    id: z.uuid(),
    helpful: z.boolean(),
    reason: z.enum(["wrong", "unanswered", "unclear", "other"]).optional(),
    message: shortText(2000).default(""),
    model: z.string().max(100).optional(),
    tools: z.array(z.string().max(60)).max(30).optional(),
    /** Only there when the user ticked the box. */
    shared: z.object({ question: z.string().max(500), answer: z.string().max(8000) }).optional(),
  }),
  z.object({
    kind: z.enum(["problem", "idea", "other"], { error: "Choose what it's about" }),
    id: z.uuid(),
    message: shortText(2000).min(3, "Write a few words first"),
  }),
]);

export const emailSchema = z.string({ error: "Enter your email" }).trim().toLowerCase().pipe(z.email("Enter a valid email address"));
// bcrypt ignores everything after 72 bytes.
export const passwordSchema = z
  .string({ error: "Enter a password" })
  .min(6, "Password must be at least 6 characters")
  .refine((p) => new TextEncoder().encode(p).length <= 72, "Password is too long");

export const registerSchema = z.object({
  name: z.string({ error: "Enter your name" }).trim().min(2, "Name must be at least 2 characters").max(100, "Name is too long"),
  email: emailSchema,
  password: passwordSchema,
});

export const tokenSchema = z.string({ error: "This link isn't complete" }).min(20, "This link isn't complete").max(200, "This link isn't complete");

export const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Choose a valid month");

export const askSchema = z.object({
  question: z.string({ error: "Type a question" }).trim().min(1, "Type a question").max(500, "Keep the question under 500 characters"),
  /** Earlier questions in this chat, so “and in October?” makes sense. */
  history: z
    .array(
      z.object({
        question: z.string().max(500),
        answer: z.string().max(4000),
        /** What happened to the changes that were prepared. */
        outcomes: z.array(z.string().max(300)).max(10),
      })
    )
    .max(6),
  today: z.string().refine(isRealDate, "The date is missing"),
});

export const firstIssue = (error: z.ZodError) => error.issues[0]?.message ?? "Please check your details";
