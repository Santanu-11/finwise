import bcrypt from "bcrypt";
import { eq } from "drizzle-orm";
import { budgets, expenses, goals, users } from "@/db/schema";
import { db } from "./db";
import { DEMO_EMAIL } from "./demoAccount";
import { findUserByEmail } from "./users";

export const DEMO_PASSWORD = "demo123";

// [category, note, usual amount, times a month]
const PATTERN: [string, string, number, number][] = [
  ["Rent", "Monthly rent", 18000, 1],
  ["Bills", "Electricity and internet", 1600, 2],
  ["Groceries", "Supermarket", 1400, 4],
  ["Food", "Eating out", 550, 6],
  ["Transport", "Fuel and cabs", 450, 5],
  ["Shopping", "Online order", 1800, 2],
  ["Entertainment", "Movies and subscriptions", 500, 2],
  ["Health", "Pharmacy", 700, 1],
];

const DEMO_PLAN = {
  currency: "INR",
  monthlyIncome: 60000,
  limits: [
    { category: "Rent", amount: 18000 },
    { category: "Groceries", amount: 6000 },
    { category: "Bills", amount: 3500 },
    { category: "Food", amount: 3000 },
    { category: "Transport", amount: 2500 },
    { category: "Shopping", amount: 3000 },
    { category: "Entertainment", amount: 1500 },
  ],
};

function demoExpenses(userId: string, months: number) {
  const now = new Date();
  const rows = [];
  for (let back = 0; back < months; back++) {
    for (const [category, note, usual, times] of PATTERN) {
      for (let i = 0; i < times; i++) {
        const day = category === "Rent" ? 1 : 1 + Math.floor(((i + Math.random()) / times) * 28);
        const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, day));
        if (date > now) continue;
        const amount = category === "Rent" ? usual : Math.round(usual * (0.7 + Math.random() * 0.6));
        rows.push({ userId, category, note, amount, currency: "INR", date: date.toISOString().slice(0, 10) });
      }
    }
  }
  return rows;
}

/** Creates the demo user with sample expenses, budgets and goals. Keeps whatever already exists. */
export async function ensureDemoUser(months = 3) {
  let user = await findUserByEmail(DEMO_EMAIL);
  if (!user) {
    const password = await bcrypt.hash(DEMO_PASSWORD, 10);
    await db()
      .insert(users)
      .values({ name: "Demo User", email: DEMO_EMAIL, password, emailVerified: new Date() })
      .onConflictDoNothing();
    user = (await findUserByEmail(DEMO_EMAIL))!;
  }
  const userId = user.id;
  if ((await db().$count(expenses, eq(expenses.userId, userId))) === 0) {
    await db().insert(expenses).values(demoExpenses(userId, months));
  }
  if ((await db().$count(goals, eq(goals.userId, userId))) === 0) {
    const year = new Date().getUTCFullYear() + 1;
    await db().insert(goals).values([
      { userId, currency: "INR", name: "Emergency fund", target: 150000, saved: 60000, targetDate: `${year}-12-31` },
      { userId, currency: "INR", name: "New laptop", target: 80000, saved: 52000, targetDate: `${year}-06-30` },
    ]);
  }
  await db().insert(budgets).values({ userId, ...DEMO_PLAN }).onConflictDoNothing();
  return { userId, expenses: await db().$count(expenses, eq(expenses.userId, userId)) };
}
