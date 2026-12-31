import { readFileSync } from "fs";
import { expect, test } from "@playwright/test";
import { alert, api, gemini, newUser, today } from "./helpers";

test("add, edit and delete an expense", async ({ page }) => {
  await newUser(page);
  await page.getByLabel("Amount").fill("250.50");
  await page.getByLabel("Date").fill("");
  await page.getByRole("button", { name: "Add Expense" }).click();
  await expect(page.getByRole("cell", { name: "₹250.50" })).toBeVisible();
  expect((await api(page, "GET", "/api/expenses")).body.expenses[0].date).toBe(today());

  await page.getByRole("button", { name: "Edit" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Amount").fill("300");
  await dialog.getByLabel("Note").fill("changed");
  await dialog.getByRole("button", { name: "Save Changes" }).click();
  await expect(page.getByRole("row", { name: /changed.*₹300\.00/ })).toBeVisible();

  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("No expenses recorded yet.")).toBeVisible();
});

test("bad input is refused and users can't reach each other's data", async ({ page, browser }) => {
  await newUser(page);
  const good = { category: "Food", amount: 5, date: "2026-12-01" };
  for (const bad of [{ date: "2026-13-45" }, { amount: -5 }, { amount: "abc" }, { category: { $gt: "" } }, { currency: "XXX" }]) {
    expect((await api(page, "POST", "/api/expenses", { ...good, ...bad })).status).toBe(400);
  }
  const { expense } = (await api(page, "POST", "/api/expenses", good)).body;
  const { goal } = (await api(page, "POST", "/api/goals", { name: "Trip", target: 100 })).body;

  const other = await (await browser.newContext()).newPage();
  await newUser(other);
  expect((await api(other, "PATCH", `/api/expenses/${expense.id}`, good)).status).toBe(404);
  expect((await api(other, "POST", `/api/goals/${goal.id}/contributions`, { amount: 5 })).status).toBe(404);
  await api(other, "DELETE", `/api/expenses/${expense.id}`);
  await api(other, "DELETE", `/api/goals/${goal.id}`);
  expect((await api(page, "GET", "/api/expenses")).body.expenses).toHaveLength(1);
  expect((await api(page, "GET", "/api/goals")).body.goals).toHaveLength(1);
});

test("CSV import previews the file and skips only bad rows", async ({ page }) => {
  await newUser(page);
  const csv = 'Category,Amount,Note,Date,Currency\nfood,"15,000",x,15/12/2026,\nFood,abc,bad,01/12/2026,\nTravel,$10,taxi,16/12/2026,USD\n';
  await page.locator("#csvUpload").setInputFiles({ name: "bank.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(page.getByText("2 expenses ready to import, 1 row will be skipped")).toBeVisible();
  await expect(page.getByText('Row 3: the amount "abc"')).toBeVisible();
  await page.getByRole("button", { name: "Import 2 expenses" }).click();
  await expect(page.getByText("2 expenses imported.")).toBeVisible();
  await expect(page.getByRole("row", { name: /Travel.*₹800\.00.*\$10\.00/ })).toBeVisible();
});

test("foreign expenses are converted, and the home currency can change and change back", async ({ page }) => {
  await newUser(page);
  await page.getByLabel("Currency").selectOption("USD");
  await expect(page.getByLabel("1 USD =")).toHaveValue("80");
  await page.getByLabel("Amount").fill("10");
  await expect(page.getByText("= ₹800.00")).toBeVisible();
  await page.getByLabel("1 USD =").fill("82"); // what the bank really charged
  await page.getByRole("button", { name: "Add Expense" }).click();
  await expect(page.getByRole("row", { name: /₹820\.00.*\$10\.00/ })).toBeVisible();
  await api(page, "POST", "/api/expenses", { category: "Food", amount: 1234.56 });
  await api(page, "PUT", "/api/budget", { monthlyIncome: 80000, limits: [{ category: "Food", amount: 1600 }] });

  // Editing the note alone must not change the amount.
  await page.reload();
  await page.getByRole("row", { name: /\$10\.00/ }).getByRole("button", { name: "Edit" }).click();
  await page.getByRole("dialog").getByLabel("Note").fill("hotel");
  await page.getByRole("dialog").getByRole("button", { name: "Save Changes" }).click();
  await expect(page.getByRole("row", { name: /hotel.*₹820\.00/ })).toBeVisible();

  const change = async (code: string) => {
    await page.goto("/settings");
    await page.getByLabel("Show all amounts in").selectOption(code);
    await expect(page.locator("#home-rate")).not.toHaveValue("");
    await page.getByRole("button", { name: `Change to ${code}` }).click();
    await expect(page.getByText(`Your home currency is now ${code}.`)).toBeVisible();
  };
  await change("USD");
  let { expenses } = (await api(page, "GET", "/api/expenses")).body;
  expect(expenses.map((e: { amount: number }) => e.amount).sort()).toEqual([10, 15.43]);
  expect((await api(page, "GET", "/api/budget")).body.plan).toMatchObject({ monthlyIncome: 1000, limits: [{ category: "Food", amount: 20 }] });
  await page.goto("/budgets");
  await expect(page.getByText("$1,000")).toBeVisible();

  await change("INR");
  ({ expenses } = (await api(page, "GET", "/api/expenses")).body);
  expect(expenses.map((e: { amount: number }) => e.amount).sort()).toEqual([1234.56, 820]);
});

test("an unknown rate can be typed in", async ({ page }) => {
  await newUser(page);
  await page.getByLabel("Currency").selectOption("THB"); // the stand-in service doesn't know it
  await expect(page.getByText("We couldn't get this exchange rate. Enter it yourself.")).toBeVisible();
  await page.getByLabel("Amount").fill("100");
  await page.getByLabel("1 THB =").fill("2.5");
  await page.getByRole("button", { name: "Add Expense" }).click();
  await expect(page.getByRole("row", { name: /₹250\.00/ })).toBeVisible();
});

test("budgets show what is over and what is left", async ({ page }) => {
  await newUser(page);
  await api(page, "POST", "/api/expenses", { category: "Rent", amount: 16000 });
  await page.goto("/budgets");
  await page.getByRole("button", { name: "Set Budgets" }).click();
  await page.getByLabel("Monthly income").fill("50000");
  await page.getByLabel("Rent").fill("15000");
  await page.getByRole("button", { name: "Save Budgets" }).click();
  await expect(page.getByText("₹1,000 over")).toBeVisible();
  await expect(page.getByText("₹34,000")).toBeVisible();
});

test("savings goals", async ({ page }) => {
  await newUser(page);
  await page.goto("/goals");
  await page.getByRole("button", { name: "Add Goal" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("What are you saving for?").fill("Laptop");
  await dialog.getByLabel("Target").fill("1000");
  await dialog.getByLabel("Already saved").fill("400");
  await dialog.getByLabel("Reach it by").fill("2099-12-31");
  await dialog.getByRole("button", { name: "Add Goal" }).click();
  await expect(page.getByText("40%")).toBeVisible();
  await expect(page.getByText(/Put aside ₹0\.\d+ a month/)).toBeVisible();

  const amount = page.getByLabel("Amount for Laptop");
  await amount.fill("500");
  await page.getByRole("button", { name: "Take out" }).click();
  await expect(alert(page)).toContainText("only has ₹400.00");
  await amount.fill("600");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Goal reached")).toBeVisible();

  await page.reload();
  await page.getByRole("listitem").filter({ hasText: "Laptop" }).getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Yes, delete" }).click();
  await expect(page.getByText("No goals yet")).toBeVisible();
});

test("another AI model takes over when the main one is overloaded", async ({ page }) => {
  await newUser(page);
  await api(page, "POST", "/api/expenses", { category: "Food", amount: 111 });
  await page.goto("/insights");
  const analyze = page.getByRole("button", { name: "Analyze My Spending" });

  await gemini("all-busy");
  await analyze.click();
  await expect(alert(page)).toContainText("very busy right now");
  await gemini("main-busy");
  await analyze.click();
  await expect(page.getByText("Test summary")).toBeVisible();
  await gemini("ok");
});

test("AI insights use saved data, recover from failures and stop at the limit", async ({ page }) => {
  const email = await newUser(page);
  await api(page, "POST", "/api/expenses", { category: "Food", amount: 111, note: "private note" });
  await api(page, "POST", "/api/goals", { name: "Trip", target: 100 });
  await page.goto("/insights");
  const analyze = page.getByRole("button", { name: "Analyze My Spending" });

  for (const mode of ["down", "bad"] as const) {
    await gemini(mode);
    await analyze.click();
    await expect(alert(page)).toContainText("didn't give a usable answer");
    await expect(analyze).toBeEnabled();
  }

  const before = (await gemini("ok")).length;
  await analyze.click();
  await expect(page.getByText("Test summary")).toBeVisible();
  const month = today().slice(0, 7);
  const forged = { month, expenses: [{ category: "FORGED", amount: 1, date: today() }] };
  expect((await api(page, "POST", "/api/ai-analysis", forged)).body.cached).toBe(true);
  const sent = await gemini();
  expect(sent).toHaveLength(before + 1);
  for (const secret of ["FORGED", "private note", email]) expect(sent.at(-1)).not.toContain(secret);
  expect(sent.at(-1)).toContain("Trip");

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export PDF" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(`finwise-insights-${month}.pdf`);
  expect(readFileSync(await file.path()).subarray(0, 5).toString()).toBe("%PDF-");

  const statuses = [];
  for (let i = 1; i <= 3; i++) {
    await api(page, "POST", "/api/expenses", { category: "Food", amount: i });
    statuses.push((await api(page, "POST", "/api/ai-analysis", { month })).status);
  }
  expect(statuses).toEqual([200, 200, 429]);
});
