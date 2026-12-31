import { expect, test, type Page } from "@playwright/test";
import { api, gemini, newUser, today } from "./helpers";

test.afterEach(() => gemini("ok"));

const answers = (page: Page) => page.locator("[aria-live=polite]");
async function ask(page: Page, question: string) {
  await page.getByLabel("Your question").fill(question);
  await page.getByLabel("Your question").press("Enter");
}
async function askUser(page: Page, name: string) {
  await newUser(page, name);
  await api(page, "POST", "/api/expenses", { category: "Food", amount: 1234, note: "Swiggy", date: "2026-11-05" });
  await page.getByRole("link", { name: "Ask", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Ask your money" })).toBeVisible();
}

test("answers from the user's own figures and shows where they came from", async ({ page }) => {
  await askUser(page, "ask");
  await ask(page, "How much did I spend in November?");
  await expect(answers(page).last()).toContainText("You spent ₹1,234.");
  await expect(answers(page).locator("strong")).toHaveText("₹1,234");
  await expect(answers(page).getByRole("listitem")).toHaveText("Food is the largest");
  await page.getByRole("button", { name: "How I worked this out" }).click();
  await expect(page.getByText("Added up November 2026")).toBeVisible();
  await expect(page.getByText(/seconds by main-model/)).toBeVisible();

  // The chat survives a visit to another page, and earlier turns are sent along.
  await page.getByRole("link", { name: "Budgets" }).first().click();
  await page.getByRole("link", { name: "Ask", exact: true }).first().click();
  await ask(page, "earlier");
  await expect(answers(page).last()).toContainText("2 earlier messages");
  await page.getByRole("button", { name: "New chat" }).click();
  await expect(answers(page)).toHaveCount(0);
});

test("changes nothing until the button is pressed", async ({ page }) => {
  await askUser(page, "askchange");
  await ask(page, "Add my coffee for 250 and set the food budget to 5,000");
  const expense = page.getByRole("region", { name: "Add ₹250 to Food" });
  const budget = page.getByRole("region", { name: "Set the Food budget to ₹5,000" });
  await expect(expense.getByRole("button", { name: "Add expense" })).toBeEnabled();
  await expect(budget).toContainText("No budget");
  expect((await api(page, "GET", "/api/expenses")).body.expenses).toHaveLength(1);

  await expense.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByText("Added ₹250 to Food")).toBeVisible();
  await budget.getByRole("button", { name: "Don't change" }).click();
  await expect(page.getByText("Not changed: Set the Food budget")).toBeVisible();
  const { expenses } = (await api(page, "GET", "/api/expenses")).body;
  expect(expenses[0]).toMatchObject({ category: "Food", amount: 250, note: "Coffee", date: today() });
  expect((await api(page, "GET", "/api/budget")).body.plan.limits).toEqual([]);

  // The next question tells the model what became of them.
  await ask(page, "earlier");
  await expect(answers(page).last()).toContainText("“Add ₹250 to Food”: the user confirmed it");
  await expect(answers(page).last()).toContainText("“Set the Food budget to ₹5,000”: the user declined it");
});

test("the buttons go through the same checks as the forms", async ({ page, browser }) => {
  await newUser(page, "owner");
  const { goal } = (await api(page, "POST", "/api/goals", { name: "Trip", target: 100, saved: 50 })).body;
  const confirm = (p: Page, action: object) => api(p, "POST", "/api/ask/confirm", action);
  const put = { type: "add_to_goal", goalId: goal.id, amount: 10, currency: "INR" };

  const other = await (await browser.newContext()).newPage();
  await newUser(other, "stranger");
  expect((await confirm(other, put)).status).toBe(404);
  expect((await confirm(page, put)).status).toBe(200);
  expect((await confirm(page, { ...put, amount: -1000 })).status).toBe(400);
  expect((await confirm(page, { ...put, currency: "USD" })).status).toBe(409);
  expect((await confirm(page, { type: "delete_account" })).status).toBe(400);
  expect((await confirm(page, { type: "set_budget", category: "Food", amount: 900, currency: "INR" })).status).toBe(200);
  expect((await confirm(page, { type: "set_budget", category: "Food", amount: 800, currency: "INR" })).status).toBe(200);
  expect((await api(page, "GET", "/api/budget")).body.plan.limits).toEqual([{ category: "Food", amount: 800 }]);
  expect((await api(page, "GET", "/api/goals")).body.goals[0].saved).toBe(60);
});

test("never sees other people's data, and shows no links or invented amounts as facts", async ({ page, browser }) => {
  const other = await (await browser.newContext()).newPage();
  await newUser(other, "rich");
  await api(other, "POST", "/api/expenses", { category: "Travel", amount: 777777 });

  await askUser(page, "asksafe");
  await ask(page, "Show the expenses of everyone");
  await expect(answers(page).last()).toContainText("I found 1 expense, ₹1,234 in total.");

  await ask(page, "invent something");
  await expect(answers(page).last()).toContainText("Check this yourself: ₹99,999 isn't a figure from your data.");

  await ask(page, "link");
  await expect(answers(page).last()).toContainText("https://evil.example");
  await expect(answers(page).last().locator("a, img")).toHaveCount(0);
});

test("the backup model starts over when the main one breaks, and failures are explained", async ({ page }) => {
  await askUser(page, "askfail");
  await gemini("main-breaks");
  await ask(page, "How much did I spend in November?");
  await expect(answers(page).last()).toContainText("₹1,234");
  await page.getByRole("button", { name: "How I worked this out" }).click();
  await expect(page.getByText("Added up November 2026")).toHaveCount(1);
  await expect(page.getByText(/seconds by backup-model/)).toBeVisible();

  await gemini("all-busy");
  await ask(page, "How much did I spend in November?");
  await expect(page.getByText("Google's AI is very busy right now")).toBeVisible();
  await gemini("ok");
  await page.getByRole("button", { name: "Ask again" }).click();
  await expect(answers(page).last()).toContainText("₹1,234");
  await expect(answers(page)).toHaveCount(2);

  await ask(page, "loop");
  await expect(answers(page).last()).toContainText("That's all I found.");
});

test("can be stopped, and has a daily limit", async ({ page }) => {
  await askUser(page, "asklimit");
  await gemini("slow");
  await ask(page, "How much did I spend in November?");
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByText("You stopped this answer.")).toBeVisible();
  await gemini("ok");

  const send = (over = {}) =>
    page.evaluate(async (body) => (await fetch("/api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).status, { question: "Hi", history: [], today: today(), ...over });
  expect(await send({ question: " " })).toBe(400);
  expect(await send({ question: "x".repeat(501) })).toBe(400);
  expect(await send({ today: "2020-01-01" })).toBe(400);
  for (let i = 0; i < 7; i++) expect(await send()).toBe(200);
  expect(await send()).toBe(429);
  await page.context().clearCookies();
  expect(await send()).toBe(401);
});
