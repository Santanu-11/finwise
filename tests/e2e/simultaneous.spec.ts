import { expect, test } from "@playwright/test";
import { addDays, weekStart } from "../../lib/dates";
import { appEnv } from "./config";
import { api, mailsTo, newUser } from "./helpers";

test("changes at the same moment are all counted", async ({ page, request }) => {
  const email = await newUser(page, "together");
  const { goal } = (await api(page, "POST", "/api/goals", { name: "Trip", target: 100 })).body;
  const add = () => api(page, "POST", `/api/goals/${goal.id}/contributions`, { amount: 1 });
  const results = await Promise.all([add(), add(), add()]);
  expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
  expect((await api(page, "GET", "/api/goals")).body.goals[0].saved).toBe(3);

  const lastWeek = addDays(weekStart(new Date().toISOString().slice(0, 10)), -5);
  await api(page, "POST", "/api/expenses", { category: "Food", amount: 10, date: lastWeek });
  await api(page, "PATCH", "/api/settings", { weeklyDigest: true });
  const run = () => request.get("/api/cron/weekly-digest", { headers: { authorization: `Bearer ${appEnv.CRON_SECRET}` } });
  await Promise.all([run(), run(), run()]);
  expect(mailsTo(email).filter((m) => m.subject.startsWith("Your week in money"))).toHaveLength(1);
});
