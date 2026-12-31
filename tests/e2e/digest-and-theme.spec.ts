import { expect, test } from "@playwright/test";
import { addDays, weekStart } from "../../lib/dates";
import { appEnv } from "./config";
import { api, mailsTo, newUser, ownIp } from "./helpers";

const digests = (email: string) => mailsTo(email).filter((m) => m.subject.startsWith("Your week in money"));
const lastWeek = () => addDays(weekStart(new Date().toISOString().slice(0, 10)), -5);

test("the weekly digest is opt-in, sent once and easy to stop", async ({ page, request }) => {
  const run = () => request.get("/api/cron/weekly-digest", { headers: { authorization: `Bearer ${appEnv.CRON_SECRET}` } });
  expect((await request.get("/api/cron/weekly-digest")).status()).toBe(401);

  const email = await newUser(page, "digest");
  await api(page, "POST", "/api/expenses", { category: "Food", amount: 777, date: lastWeek() });
  await run();
  expect(digests(email)).toHaveLength(0);

  await page.goto("/settings");
  await page.getByLabel(/Email me a summary/).click();
  await expect(page.getByText("You'll get your digest every Monday.")).toBeVisible();
  await run();
  await run();
  expect(digests(email)).toHaveLength(1);
  expect(digests(email)[0].text).toContain("₹777");

  // The button that Gmail and others show next to the sender.
  const oneClick = digests(email)[0].headers!["List-Unsubscribe"].slice(1, -1);
  expect((await request.post(`${oneClick}x`)).status()).toBe(400);
  await page.goto(digests(email)[0].text.match(/http\S+unsubscribe\S+/)![0]);
  await page.getByRole("button", { name: "Turn it off" }).click();
  await expect(page.getByText("The weekly digest is off.")).toBeVisible();
  await page.goto("/settings");
  await expect(page.getByLabel(/Email me a summary/)).not.toBeChecked();
});

test("the demo account works and its settings are locked", async ({ page }) => {
  await ownIp(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Try Demo" }).click();
  await expect(page.getByRole("button", { name: "Add Expense" })).toBeVisible();
  await page.goto("/goals");
  await expect(page.getByText("Emergency fund")).toBeVisible();
  await page.goto("/settings");
  await expect(page.getByLabel("Show all amounts in")).toBeDisabled();
  expect((await api(page, "PUT", "/api/settings/currency", { currency: "USD", rate: 1 })).status).toBe(403);
});

test("dark mode follows the device until the user chooses", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const html = page.locator("html");
  await expect(html).toHaveClass(/dark/);
  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await expect(html).not.toHaveClass(/dark/);
  await page.reload();
  await expect(html).not.toHaveClass(/dark/);
});

test("no page is wider than a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await newUser(page);
  await api(page, "POST", "/api/expenses", { category: "Food", amount: 1234567.89 });
  await api(page, "POST", "/api/goals", { name: "A rather long name for a savings goal", target: 100000 });
  for (const route of ["/dashboard", "/budgets", "/goals", "/ask", "/ai", "/insights", "/settings"]) {
    await page.goto(route);
    await expect(page.getByText(/^Loading/)).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), route).toBeLessThanOrEqual(360);
  }
});
