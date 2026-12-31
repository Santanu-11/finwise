import { readFileSync } from "fs";
import { expect, test } from "@playwright/test";
import type { AdminView } from "../../lib/adminView";
import { api, latestLink, newUser, PASSWORD, signIn, signUp } from "./helpers";

test("feedback reaches the admin, and only says what the user shared", async ({ page, browser }) => {
  const email = await newUser(page, "feedback");
  await api(page, "POST", "/api/expenses", { category: "Food", amount: 1234, date: "2026-11-05" });
  await page.getByRole("link", { name: "Ask", exact: true }).first().click();
  const ask = async (question: string) => {
    await page.getByLabel("Your question").fill(question);
    await page.getByLabel("Your question").press("Enter");
    await expect(page.locator("[aria-live=polite]").last().getByText("Was this helpful?")).toBeVisible();
  };
  const last = page.locator("[aria-live=polite]").last();

  await ask("How much did I spend in November?");
  await last.getByRole("button", { name: "Yes" }).click();
  await expect(last.getByText("Thanks. Good to know")).toBeVisible();

  await ask("How much did I spend in November, my secret one?");
  await last.getByRole("button", { name: "No", exact: true }).click();
  await last.getByLabel("A figure is wrong").check();
  await last.getByRole("button", { name: "Send" }).click();
  await expect(last.getByText("Thanks. This helps")).toBeVisible();

  await ask("How much did I spend in November, and share this?");
  await last.getByRole("button", { name: "No", exact: true }).click();
  await last.getByLabel("What did you expect?").fill("Also the number of expenses");
  await last.getByLabel(/Send my question and this answer along/).check();
  await last.getByRole("button", { name: "Send" }).click();
  await expect(last.getByText("Thanks. This helps")).toBeVisible();

  await page.goto("/settings");
  await expect(page.getByRole("link", { name: "admin page" })).toHaveCount(0);
  await page.getByRole("link", { name: "Send feedback" }).click();
  await page.getByRole("button", { name: "An idea" }).click();
  await page.getByLabel("What would you like to do").fill("Read bank PDFs");
  await page.getByRole("button", { name: "Send feedback" }).click();
  await expect(page.getByText("Thanks, your feedback was sent.")).toBeVisible();
  expect((await api(page, "GET", "/api/admin")).status).toBe(403);
  expect((await api(page, "PATCH", "/api/admin", { fixed: "x" })).status).toBe(403);
  await page.evaluate((email) => fetch("/api/errors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ page: "/budgets?token=abc", name: "TypeError", message: `Cannot read "${email}" of ${email} at 500` }) }), email);

  const boss = await (await browser.newContext()).newPage();
  await signUp(boss, "chief@example.com");
  await boss.goto(latestLink("chief@example.com"));
  await boss.getByRole("button", { name: "Confirm email" }).click();
  await expect(boss.getByText("Your email is confirmed.")).toBeVisible();
  await signIn(boss, "chief@example.com");
  await expect(boss).toHaveURL(/dashboard/);
  const view = (await api(boss, "GET", "/api/admin")).body as AdminView;
  const all = JSON.stringify(view);
  expect(all).not.toContain("secret one");
  expect(all).not.toContain(email);
  expect(all).not.toContain("token=abc");
  expect(view.answers.helpful).toBeGreaterThanOrEqual(1);
  expect(view.people.started).toBeGreaterThanOrEqual(1);
  const shared = view.feedback.find((f) => f.message === "Also the number of expenses")!;
  expect(shared).toMatchObject({ question: "How much did I spend in November, and share this?", model: "main-model", done: false });
  expect(shared.answer).toContain("₹1,234");
  expect(view.feedback.find((f) => f.reason === "wrong")).toMatchObject({ question: null, answer: null, message: "" });

  await boss.goto("/admin");
  await expect(boss.getByText("Page /budgets")).toBeVisible();
  const idea = boss.getByRole("listitem").filter({ hasText: "Read bank PDFs" });
  await idea.getByRole("button", { name: "Mark as done" }).click();
  await expect(idea).toHaveCount(0);
  await boss.getByRole("listitem").filter({ hasText: "Page /budgets" }).getByRole("button", { name: "Mark as fixed" }).click();
  await expect(boss.getByText("Page /budgets")).toHaveCount(0);
});

test("data can be taken along, and the account can be deleted for good", async ({ page, browser }) => {
  const email = await newUser(page, "leaving");
  await api(page, "POST", "/api/expenses", { category: "Food", amount: 12.5, note: "=1+1 दोसा", date: "2026-12-01", currency: "USD" });
  await api(page, "POST", "/api/goals", { name: "Trip", target: 100 });
  await page.goto("/settings");
  const download = async (name: string) => {
    const wait = page.waitForEvent("download");
    await page.getByRole("link", { name }).click();
    return readFileSync(await (await wait).path(), "utf8");
  };
  const csv = await download("Expenses (CSV)");
  expect(csv).toContain("2026-12-01,Food,12.5,USD,\"'=1+1 दोसा\"");
  const all = await download("Everything (JSON)");
  expect(JSON.parse(all)).toMatchObject({ account: { email }, goals: [{ name: "Trip" }], expenses: [{ amount: 1000 }] });
  expect(all).not.toMatch(/password|\$2b\$/);

  // The file can be imported again.
  const other = await (await browser.newContext()).newPage();
  await newUser(other, "arriving");
  await other.locator("#csvUpload").setInputFiles({ name: "old.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await other.getByRole("button", { name: "Import 1 expense" }).click();
  await expect(other.getByRole("row", { name: /Food.*₹1,000\.00.*\$12\.50/ })).toBeVisible();

  await page.getByRole("button", { name: "Delete my account" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/to confirm/).fill(email);
  await dialog.getByLabel("Your password").fill("wrong-one");
  await dialog.getByRole("button", { name: "Delete everything" }).click();
  await expect(dialog.getByRole("alert")).toContainText("isn't right");
  await dialog.getByLabel("Your password").fill(PASSWORD);
  await dialog.getByRole("button", { name: "Delete everything" }).click();
  await expect(page).toHaveURL(/:\d+\/$/);
  await signIn(page, email);
  await expect(page).toHaveURL(/signin/);
});
