// Starts everything the browser tests need: a throwaway PostgreSQL, stand-ins for
// Gemini and the exchange rate service, and the built app.
import { spawn, spawnSync } from "child_process";
import { mkdirSync, mkdtempSync, rmSync } from "fs";
import http from "http";
import { tmpdir } from "os";
import path from "path";
import { Client } from "pg";
import { agentReply } from "./fakeAgent";
import { appEnv, DATABASE_URL, FAKES_PORT, MAIL_DIR, PORT, POSTGRES_PORT } from "./config";

let gemini: "ok" | "down" | "bad" | "main-busy" | "main-breaks" | "all-busy" | "slow" = "ok";
const geminiRequests: string[] = [];

const fakes = http.createServer(async (req, res) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  const url = new URL(req.url!, "http://x");
  const reply = (status: number, data: unknown) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  };

  if (url.pathname === "/control") {
    if (url.searchParams.has("gemini")) gemini = url.searchParams.get("gemini") as typeof gemini;
    return reply(200, geminiRequests);
  }
  if (url.pathname === "/v2/rates") {
    const [base, quote] = [url.searchParams.get("base"), url.searchParams.get("quotes")];
    const perUnit: Record<string, number> = { INR: 1, USD: 80, EUR: 90 };
    if (!perUnit[base!] || !perUnit[quote!]) return reply(404, { message: "not found" });
    return reply(200, [{ date: url.searchParams.get("from"), base, quote, rate: perUnit[base!] / perUnit[quote!] }]);
  }
  geminiRequests.push(body);
  if (gemini === "down") return reply(400, { error: { code: 400, message: "down", status: "FAILED" } });
  if (gemini === "all-busy" || (gemini === "main-busy" && url.pathname.includes("main-model"))) {
    return reply(503, { error: { code: 503, message: "high demand", status: "UNAVAILABLE" } });
  }
  if (url.pathname.includes("streamGenerateContent")) {
    const model = url.pathname.match(/models\/([^:]+)/)![1];
    const request = JSON.parse(body);
    // Fails halfway: after the first lookup.
    if (gemini === "main-breaks" && model === "main-model" && request.contents.length > 1) {
      return reply(503, { error: { code: 503, message: "high demand", status: "UNAVAILABLE" } });
    }
    const chunks = agentReply(request, model);
    if (!chunks) return reply(400, { error: { code: 400, message: "missing thought_signature", status: "INVALID_ARGUMENT" } });
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    for (const chunk of chunks) {
      if (gemini === "slow") await new Promise((r) => setTimeout(r, 1500));
      res.write(`data: ${JSON.stringify(chunk)}\r\n\r\n`);
    }
    return res.end();
  }
  const text =
    gemini === "bad"
      ? "not json"
      : JSON.stringify({ summary: "Test summary ₹", observations: ["One"], savingsSuggestions: ["Two"], budgetAdvice: ["Three"] });
  reply(200, { candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason: "STOP" }] });
});

async function main() {
  rmSync(MAIL_DIR, { recursive: true, force: true });
  mkdirSync(MAIL_DIR, { recursive: true });
  fakes.listen(FAKES_PORT, "127.0.0.1");

  const database = new URL(DATABASE_URL).pathname.slice(1);
  if (!database.includes("test")) throw new Error("The test database's name must contain “test”, because it is emptied first");

  let stopPostgres = async () => {};
  if (!process.env.TEST_DATABASE_URL) {
    const { default: EmbeddedPostgres } = await import("embedded-postgres");
    const postgres = new EmbeddedPostgres({
      databaseDir: path.join(mkdtempSync(path.join(tmpdir(), "finwise-")), "data"),
      user: "postgres",
      password: "postgres",
      port: POSTGRES_PORT,
      persistent: false,
      initdbFlags: ["--encoding=UTF8", "--locale=C"],
      onLog: () => {},
    });
    await postgres.initialise();
    await postgres.start();
    await postgres.createDatabase(database);
    stopPostgres = () => postgres.stop();
  }

  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();
  await client.query("drop schema if exists drizzle cascade; drop schema public cascade; create schema public;");
  await client.end();
  const env = { ...process.env, ...appEnv };
  const migrated = spawnSync(process.execPath, ["--import", "tsx", "scripts/migrate.ts"], { env, stdio: "inherit" });
  if (migrated.status !== 0) throw new Error("The test database could not be prepared");

  const app = spawn(process.execPath, [path.resolve("node_modules/next/dist/bin/next"), "start", "-p", String(PORT)], {
    env: { ...env, NODE_ENV: "production" },
    stdio: "inherit",
  });
  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    app.kill();
    await stopPostgres();
    process.exit();
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  app.on("exit", stop);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
