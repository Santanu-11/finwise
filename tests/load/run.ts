// How fast is the app with many people and a lot of data? Run it with: npm run load
// Uses the built app and a throwaway database, never your own.
import { spawn } from "child_process";
import bcrypt from "bcrypt";
import { Client } from "pg";
import { DATABASE_URL, PORT } from "../e2e/config";

const PEOPLE = Number(process.env.LOAD_PEOPLE) || 20;
const EXPENSES = Number(process.env.LOAD_EXPENSES) || 5000;
const ROUNDS = 5;
const BASE = `http://localhost:${PORT}`;

async function signIn(email: string) {
  const jar = new Map<string, string>();
  const keep = (res: Response) => res.headers.getSetCookie().forEach((c) => jar.set(c.split("=")[0], c.split(";")[0]));
  const cookie = () => [...jar.values()].join("; ");
  const csrf = await fetch(`${BASE}/api/auth/csrf`);
  keep(csrf);
  const { csrfToken } = (await csrf.json()) as { csrfToken: string };
  keep(
    await fetch(`${BASE}/api/auth/callback/credentials`, {
      method: "POST",
      redirect: "manual",
      headers: { cookie: cookie(), "Content-Type": "application/x-www-form-urlencoded", "x-forwarded-for": `10.9.0.${email.length}` },
      body: new URLSearchParams({ csrfToken, email, password: "load-test", json: "true" }),
    })
  );
  if (![...jar.keys()].some((k) => k.includes("session-token"))) throw new Error(`${email} couldn't sign in`);
  return cookie();
}

async function seed() {
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();
  const password = await bcrypt.hash("load-test", 10);
  await client.query(
    `insert into users (name, email, password, email_verified) select 'Load ' || i, 'load' || i || '@example.com', $1, now() from generate_series(1, $2::int) i`,
    [password, PEOPLE]
  );
  await client.query(
    `insert into expenses (user_id, category, amount, currency, note, date)
     select u.id, (array['Food','Groceries','Transport','Shopping','Bills'])[1 + i % 5], 50 + (i * 37) % 2000, 'INR', 'UPI/DR/' || i || '/SHOP ' || i % 300, current_date - (i % 1100)
     from users u, generate_series(1, $1::int) i where u.email like 'load%'`,
    [EXPENSES]
  );
  await client.query("analyze");
  await client.end();
}

const at = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];

async function measure(name: string, cookies: string[], call: (cookie: string, n: number) => Promise<Response>) {
  const times: number[] = [];
  let failed = 0, bytes = 0, n = 0;
  const began = performance.now();
  await Promise.all(
    cookies.map(async (cookie) => {
      for (let i = 0; i < ROUNDS; i++) {
        const started = performance.now();
        const res = await call(cookie, n++);
        bytes = (await res.arrayBuffer()).byteLength;
        times.push(performance.now() - started);
        if (!res.ok) failed++;
      }
    })
  );
  const seconds = (performance.now() - began) / 1000;
  times.sort((a, b) => a - b);
  console.log(`| ${name} | ${at(times, 0.5).toFixed(0)} ms | ${at(times, 0.95).toFixed(0)} ms | ${(times.length / seconds).toFixed(0)} | ${(bytes / 1024).toFixed(0)} KB | ${failed} |`);
  return failed;
}

async function main() {
  const server = spawn(process.execPath, ["--import", "tsx", "tests/e2e/server.ts"], { stdio: ["ignore", "ignore", "inherit"] });
  try {
    for (let i = 0; ; i++) {
      if (await fetch(BASE).then((r) => r.ok, () => false)) break;
      if (i > 120) throw new Error("The app didn't start. Run npm run build first.");
      await new Promise((r) => setTimeout(r, 1000));
    }
    await seed();
    const cookies: string[] = [];
    for (let i = 1; i <= PEOPLE; i++) cookies.push(await signIn(`load${i}@example.com`));
    const get = (url: string) => (cookie: string) => fetch(BASE + url, { headers: { cookie } });
    const post = (url: string, body: (n: number) => unknown) => (cookie: string, n: number) =>
      fetch(BASE + url, { method: "POST", headers: { cookie, "Content-Type": "application/json" }, body: JSON.stringify(body(n)) });

    console.log(`\n${PEOPLE} people at the same time, ${EXPENSES.toLocaleString("en-IN")} expenses each\n`);
    console.log("| Request | Median | 95% are faster than | Requests per second | Size | Failed |\n|---|---|---|---|---|---|");
    let failed = await measure("Warm-up", cookies.slice(0, 3), get("/api/expenses"));
    failed += await measure("List of expenses", cookies, get("/api/expenses"));
    failed += await measure("Totals for the charts", cookies, get("/api/spending"));
    failed += await measure("Budget", cookies, get("/api/budget"));
    failed += await measure("Add an expense", cookies, post("/api/expenses", (n) => ({ category: "Food", amount: 10 + n, note: "Load test" })));
    failed += await measure("Category from a note", cookies, post("/api/categorize", (n) => ({ notes: [`UPI/DR/${n}/SRI BALAJI MEDICALS/HDFC`] })));
    if (failed) process.exitCode = 1;
  } finally {
    server.kill("SIGTERM");
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
