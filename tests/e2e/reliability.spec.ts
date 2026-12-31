import { expect, test } from "@playwright/test";
import { api, newUser } from "./helpers";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

test("sending the same thing twice saves it once", async ({ page, browser }) => {
  await newUser(page, "twice");
  const coffee = { category: "Food", amount: 90, note: "Coffee", request: id(1) };
  const sent = await Promise.all([1, 2, 3].map(() => api(page, "POST", "/api/expenses", coffee)));
  expect(sent.map((r) => r.status).sort()).toEqual([200, 200, 201]);
  expect(new Set(sent.map((r) => r.body.expense.id)).size).toBe(1);

  const file = { rows: [{ category: "Bills", amount: 10 }, { category: "Bills", amount: 10 }], request: id(2) };
  for (let i = 0; i < 2; i++) expect((await api(page, "POST", "/api/expenses/import", file)).body.imported).toBe(2);
  expect((await api(page, "GET", "/api/expenses")).body.expenses).toHaveLength(3);

  const goal = { name: "Trip", target: 100, request: id(3) };
  const goals = await Promise.all([1, 2].map(() => api(page, "POST", "/api/goals", goal)));
  expect(goals[0].body.goal.id).toBe(goals[1].body.goal.id);
  const pay = `/api/goals/${goals[0].body.goal.id}/contributions`;
  await Promise.all([1, 2].map(() => api(page, "POST", pay, { amount: 10, request: id(4) })));
  await api(page, "POST", pay, { amount: 10, request: id(5) });
  expect((await api(page, "GET", "/api/goals")).body.goals[0].saved).toBe(20);

  const add = { type: "add_expense", expense: { category: "Food", amount: 5, currency: "INR" }, request: id(6) };
  for (let i = 0; i < 2; i++) expect((await api(page, "POST", "/api/ask/confirm", add)).status).toBe(200);
  expect((await api(page, "GET", "/api/expenses")).body.expenses).toHaveLength(4);

  // Somebody else with the same request id gets their own expense, and sees nothing of the first one.
  const other = await (await browser.newContext()).newPage();
  await newUser(other, "twiceother");
  expect((await api(other, "POST", "/api/expenses", { ...coffee, note: "Mine" })).body.expense.note).toBe("Mine");
});

test("a lost answer doesn't lead to a second expense", async ({ page }) => {
  await newUser(page, "lost");
  let calls = 0;
  await page.route("**/api/expenses", async (route) => {
    if (route.request().method() !== "POST" || ++calls > 1) return route.continue();
    await route.fetch(); // it is saved, but the browser never hears about it
    await route.abort();
  });
  await page.getByLabel("Amount").fill("75");
  await page.getByRole("button", { name: "Add Expense" }).click();
  await expect(page.getByText("Can't reach the server")).toBeVisible();
  await page.getByRole("button", { name: "Add Expense" }).click();
  await expect(page.getByRole("cell", { name: "₹75.00" })).toHaveCount(1);
  await expect(page.getByLabel("Amount")).toHaveValue("");

  // The same amount once more is meant as a second expense.
  await page.getByLabel("Amount").fill("75");
  await page.getByRole("button", { name: "Add Expense" }).click();
  await expect(page.getByRole("cell", { name: "₹75.00" })).toHaveCount(2);
});

test("two open tabs can't overwrite each other", async ({ page }) => {
  await newUser(page, "tabs");
  await api(page, "POST", "/api/expenses", { category: "Food", amount: 100, note: "first" });
  const tab = await page.context().newPage();
  for (const p of [page, tab]) {
    await p.goto("/dashboard");
    await p.getByRole("button", { name: "Edit", exact: true }).click();
  }
  const save = async (p: typeof page, note: string) => {
    await p.getByRole("dialog").getByLabel("Note").fill(note);
    await p.getByRole("dialog").getByRole("button", { name: "Save Changes" }).click();
  };
  await save(page, "from the first tab");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await save(tab, "from the second tab");
  await expect(tab.getByRole("dialog").getByRole("alert")).toContainText("changed in another tab");
  await tab.getByRole("button", { name: "Cancel" }).click();
  await tab.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(tab.getByRole("dialog").getByLabel("Note")).toHaveValue("from the first tab");
  await save(tab, "both");
  await expect(tab.getByRole("cell", { name: "both" })).toBeVisible();

  // Budgets: ten saves of the same version at once, and only one of them counts.
  const plan = (n: number) => ({ monthlyIncome: n + 1, limits: [], version: 0 });
  const saves = await Promise.all([...Array(10).keys()].map((n) => api(page, "PUT", "/api/budget", plan(n))));
  expect(saves.filter((r) => r.status === 200)).toHaveLength(1);
  expect(saves.filter((r) => r.status === 409)).toHaveLength(9);

  // The agent's button changes one category, whatever else is saved at the same moment.
  const limit = (category: string) => api(page, "POST", "/api/ask/confirm", { type: "set_budget", category, amount: 50, currency: "INR" });
  await Promise.all(["Food", "Bills", "Rent"].map(limit));
  expect((await api(page, "GET", "/api/budget")).body.plan.limits).toHaveLength(3);

  const { goal } = (await api(page, "POST", "/api/goals", { name: "Trip", target: 100 })).body;
  await api(page, "POST", `/api/goals/${goal.id}/contributions`, { amount: 1 });
  expect((await api(page, "PATCH", `/api/goals/${goal.id}`, { name: "Old", target: 50, version: goal.version })).status).toBe(409);
});

test("the totals from the database match the list, in every currency", async ({ page }) => {
  await newUser(page, "totals");
  const rows = [...Array(60).keys()].map((i) => ({ category: ["Food", "food", "Bills"][i % 3], amount: 10.37 + i * 1.11, date: `2026-${String(1 + (i % 9)).padStart(2, "0")}-15`, ...(i % 4 === 0 ? { currency: "USD" } : {}) }));
  await api(page, "POST", "/api/expenses/import", { rows });

  const compare = async () => {
    const { expenses } = (await api(page, "GET", "/api/expenses?limit=1000")).body;
    const { spending } = (await api(page, "GET", "/api/spending")).body;
    const sum = (list: { amount: number }[]) => list.reduce((s, x) => s + x.amount, 0);
    expect(expenses).toHaveLength(60);
    expect(spending.reduce((n: number, t: { count: number }) => n + t.count, 0)).toBe(60);
    expect(sum(spending)).toBeCloseTo(sum(expenses), 2);
    const may = (x: { date: string }) => x.date.startsWith("2026-05");
    expect(sum(spending.filter(may))).toBeCloseTo(sum(expenses.filter(may)), 2);
  };
  await compare();
  for (const [currency, rate] of [["USD", 0.0125], ["EUR", 0.9], ["INR", 90]]) {
    expect((await api(page, "PUT", "/api/settings/currency", { currency, rate })).status).toBe(200);
    await compare();
  }

  await page.goto("/dashboard");
  await expect(page.getByRole("row")).toHaveCount(26); // with the header
  await page.getByRole("button", { name: "Show 35 more" }).click();
  await expect(page.getByRole("row")).toHaveCount(61);
  await expect(page.getByRole("button", { name: /Show .* more/ })).toHaveCount(0);
  expect((await api(page, "GET", "/api/expenses?limit=-1")).status).toBe(400);
});

test("other websites can neither show the app nor change anything", async ({ page, request }) => {
  await newUser(page, "headers");
  const headers = (await request.get("/dashboard")).headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["content-security-policy"]).toContain("connect-src 'self'");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-powered-by"]).toBeUndefined();

  const send = (site: string) => page.context().request.post("/api/expenses", { data: { category: "Food", amount: 1 }, headers: { "sec-fetch-site": site } });
  expect((await send("cross-site")).status()).toBe(403);
  expect((await send("same-origin")).status()).toBe(201);

  const health = await request.get("/api/health");
  expect([health.status(), (await health.json()).ok]).toEqual([200, true]);
});
