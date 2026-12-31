import { expect, test, type Page } from "@playwright/test";
import type { AiActivity } from "../../lib/aiActivity";
import { api, gemini, latestLink, newUser, signIn, signUp, today } from "./helpers";

test.afterEach(() => gemini("ok"));

const ask = (page: Page, question: string) =>
  page.evaluate(
    async (body) => {
      const res = await fetch("/api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      return res.text();
    },
    { question, history: [], today: today() }
  );
const activity = async (page: Page, query = "") => (await api(page, "GET", `/api/ai-runs?days=7${query}`)).body as AiActivity;

test("records what the AI did, but not what was said", async ({ page }) => {
  await newUser(page, "trace");
  await page.goto("/ai");
  await expect(page.getByText("Nothing to show for these 7 days yet")).toBeVisible();

  await api(page, "POST", "/api/expenses", { category: "Food", amount: 1234, note: "Swiggy secret", date: "2026-11-05" });
  await ask(page, "How much did I spend on my secret in November?");
  await gemini("main-breaks");
  await ask(page, "How much did I spend in November?");
  await gemini("all-busy");
  await ask(page, "How much did I spend in November?");
  await gemini("ok");
  await ask(page, "invent something");
  await api(page, "POST", "/api/ai-analysis", { month: "2026-11" });

  await expect.poll(async () => (await activity(page)).total.requests).toBe(5);
  const { total, recent, parts, days, admin } = await activity(page);
  expect(total).toMatchObject({ done: 4, failed: 1, stopped: 0, fellBack: 2, corrected: 1, unsupported: 1 });
  expect(admin).toBe(false);
  expect(days).toHaveLength(7);
  expect(days.reduce((n, d) => n + d.done + d.failed, 0)).toBe(5);
  expect(parts.find((p) => p.name === "month_summary")).toMatchObject({ kind: "tool", errors: 0 });
  expect(recent[0]).toMatchObject({ feature: "insights", status: "done", model: "main-model", steps: 1 });
  expect(recent[2]).toMatchObject({ status: "failed", error: "503", model: "backup-model", fellBack: true });
  expect(recent[4].spans.map((s) => s.name)).toEqual(["main-model", "month_summary", "main-model"]);
  expect(recent[4].inputTokens).toBe(1800);
  expect(JSON.stringify(recent)).not.toMatch(/secret|Swiggy|1234|invent/i);

  await page.reload();
  await expect(page.getByText("80%")).toBeVisible();
  await expect(page.getByText("The backup model took over 2 times.")).toBeVisible();
  await page.getByRole("button", { name: /Ask Failed/ }).click();
  await expect(page.getByText("Overloaded", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "30 days" }).click();
  await expect(page.getByRole("button", { name: "30 days" })).toHaveAttribute("aria-pressed", "true");
});

test("records a stopped answer", async ({ page }) => {
  await newUser(page, "tracestop");
  await gemini("slow");
  await page.goto("/ask");
  await page.getByLabel("Your question").fill("How much did I spend in November?");
  await page.getByLabel("Your question").press("Enter");
  await page.getByRole("button", { name: "Stop" }).click();
  await expect.poll(async () => (await activity(page)).total.stopped, { timeout: 15_000 }).toBe(1);
});

test("only an admin sees everyone's requests, and not whose they are", async ({ page, browser }) => {
  await newUser(page, "someone");
  await ask(page, "How much did I spend in November?");
  await expect.poll(async () => (await activity(page)).total.requests).toBe(1);
  expect((await api(page, "GET", "/api/ai-runs?everyone=1")).status).toBe(403);
  expect((await api(page, "GET", "/api/ai-runs?days=9000")).status).toBe(400);

  const boss = await (await browser.newContext()).newPage();
  await signUp(boss, "boss@example.com");
  await boss.goto(latestLink("boss@example.com"));
  await boss.getByRole("button", { name: "Confirm email" }).click();
  await expect(boss.getByText("Your email is confirmed.")).toBeVisible();
  await signIn(boss, "boss@example.com");
  await expect(boss.getByRole("button", { name: "Add Expense" })).toBeVisible();
  expect((await activity(boss)).total.requests).toBe(0);
  const all = await activity(boss, "&everyone=1");
  expect(all.total.requests).toBeGreaterThan(0);
  expect(all.recent[0]).toMatchObject({ userId: null });
  await boss.goto("/ai");
  await boss.getByRole("button", { name: "Everyone" }).click();
  await expect(boss.getByRole("heading", { name: "Latest requests" })).toBeVisible();
});
