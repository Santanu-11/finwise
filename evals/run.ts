// Asks the assistant the questions in cases.ts and scores the answers.
// See "Evals" in the README. Needs GEMINI_API_KEY, but no database.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "fs";
import path from "path";
import { geminiModel } from "../lib/agent/gemini";
import { groupOf } from "./cases";
import { DailyLimit, paceOf, patient, Unusable } from "./patient";
import { comparison, isComplete, overview, report, scoresOf, summary, type Run } from "./report";
import { score } from "./score";
import { askCase, caseKey, casesFor, fingerprint, newCasesFor, type Mode } from "./setup";

const RESULTS = path.join(import.meta.dirname, "results");
const README = path.join(import.meta.dirname, "..", "README.md");
const WORDS = ["quick", "new", "again", "no-tools", "report"];
const OPTIONS = ["model", "name", "only", "rpm", "with"];

// Without dashes, because PowerShell removes the "--" that npm needs to pass them on.
const args = process.argv.slice(2);
const words = args.filter((a) => !a.includes("="));
const options = Object.fromEntries(args.filter((a) => a.includes("=")).map((a) => [a.slice(0, a.indexOf("=")), a.slice(a.indexOf("=") + 1)]));

const fileOf = (id: string) => path.join(RESULTS, `${id}.json`);
const readRuns = () =>
  readdirSync(RESULTS)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(readFileSync(path.join(RESULTS, f), "utf8")) as Run)
    .sort((a, b) => a.updated.localeCompare(b.updated));

function save(run: Run) {
  run.updated = new Date().toISOString();
  // Written next to it first, so stopping halfway never leaves half a file.
  writeFileSync(`${fileOf(run.id)}.tmp`, `${JSON.stringify(run, null, 1)}\n`);
  renameSync(`${fileOf(run.id)}.tmp`, fileOf(run.id));
}

function stop(message: string): never {
  console.error(`\n${message}`);
  process.exit(1);
}

async function main() {
  mkdirSync(RESULTS, { recursive: true });
  const unknown = [...words.filter((w) => !WORDS.includes(w)), ...Object.keys(options).filter((o) => !OPTIONS.includes(o))];
  if (unknown.length) stop(`I don't know "${unknown.join(", ")}". Use: npm run eval [${WORDS.join("] [")}] [${OPTIONS.join("=…] [")}=…]`);

  const mode: Mode = words.includes("no-tools") ? "no-tools" : "agent";
  const modelName = options.model || process.env.EVAL_MODEL || "gemini-3.5-flash-lite";
  const print = await fingerprint(mode);
  const id = `${modelName}-${mode}-${print}`.replace(/[^\w.-]/g, "_");

  let run: Run = { id, name: "", mode, model: modelName, fingerprint: print, updated: "", results: {} };
  if (existsSync(fileOf(id))) run = JSON.parse(readFileSync(fileOf(id), "utf8"));
  if (options.name) run.name = options.name;

  let ended = "";
  if (!words.includes("report")) ended = await askAll(run);

  const runs = readRuns();
  const latest = runs.find((r) => r.id === id) ?? runs.findLast((r) => r.mode === mode) ?? runs.at(-1);
  if (!latest) stop("There are no results yet. Run: npm run eval");
  const others = runs.filter((r) => r.id !== latest.id);
  const before = options.with
    ? others.findLast((r) => [r.id, r.name, r.mode, r.model, r.fingerprint.slice(0, 4)].includes(options.with))
    : others.findLast((r) => r.model === latest.model && r.mode === latest.mode && isComplete(r)) ?? others.findLast((r) => r.model === latest.model && isComplete(r));
  if (options.with && !before) stop(`There is no other run called "${options.with}". Use its name, its four letters, its model, or no-tools.`);

  writeFileSync(path.join(import.meta.dirname, "REPORT.md"), report(runs, latest, before ?? null));
  updateReadme(runs.filter(isComplete));

  const scores = scoresOf(latest);
  const passed = [...scores.values()].filter((s) => s.passed).length;
  console.log(`\n${passed} of ${scores.size} passed${isComplete(latest) ? "" : ` (${casesFor(latest.mode).length - scores.size} still to ask)`}. Details: evals/REPORT.md`);
  const unseen = [...scoresOf(latest, newCasesFor(latest.mode)).values()];
  if (unseen.length) console.log(`New questions: ${unseen.filter((s) => s.passed).length} of ${unseen.length} passed.`);
  if (before && scores.size) {
    const c = comparison(latest, before);
    console.log(`Compared with ${summary(before).name} on ${before.model}: ${c.fixed.length} fixed, ${c.broken.length} broken, ${c.verdict}.`);
    if (c.verdict === "worse" && before.mode === latest.mode && isComplete(latest)) process.exitCode = 1;
  }
  if (ended) stop(ended);
}

/** Asks what isn't answered yet. Returns a message when it had to stop early. */
async function askAll(run: Run) {
  const chosen = (words.includes("new") ? newCasesFor(run.mode) : casesFor(run.mode))
    .filter((c) => !options.only || options.only.split(",").some((o) => c.id === o || groupOf(c) === o))
    .filter((_, i) => !words.includes("quick") || i % 5 === 0);
  if (chosen.length === 0) stop(`There are no questions called "${options.only}". Use a group such as "search", or an id such as "search/goa".`);
  if (words.includes("again")) for (const c of chosen) delete run.results[c.id];
  const todo = chosen.filter((c) => run.results[c.id]?.key !== caseKey(c));
  if (todo.length === 0) {
    console.log("These questions are already answered with this prompt, these tools and this model. Add the word again to ask them again.");
    if (options.name) save(run);
    return "";
  }
  if (!process.env.GEMINI_API_KEY) stop("GEMINI_API_KEY is missing. Add it to .env.local.");

  // The free tier allows few requests a minute. A paid key can go much faster, for example rpm=300.
  const perMinute = Number(options.rpm) || (run.model.includes("lite") ? 10 : 5);
  const calls = run.mode === "agent" ? 2.5 : 1;
  console.log(`${run.mode === "agent" ? "The agent" : "No tools"} on ${run.model}: ${todo.length} questions, about ${Math.round(todo.length * calls)} requests, at ${perMinute} a minute.`);
  console.log("You can stop with Ctrl+C at any time. The next run goes on from there.\n");

  const queue = [...todo];
  const turn = paceOf(perMinute);
  let count = 0;
  let ended = "";
  async function work() {
    const model = patient(geminiModel(run.model, 0), { turn, log: (text) => console.log(`      ${text}`) });
    for (let c = queue.shift(); c && !ended; c = queue.shift()) {
      const before = model.busyMs();
      try {
        const outcome = { ...(await askCase(c, model, run.mode)), ms: model.busyMs() - before };
        run.results[c.id] = { key: caseKey(c), ...outcome };
        save(run);
        const s = score(c, outcome, { withTools: run.mode === "agent" });
        console.log(`${String(++count).padStart(3)}/${todo.length}  ${s.passed ? "✔" : "✘"} ${c.id}${s.passed ? "" : `  ${s.problems[0]}`}`);
      } catch (err) {
        if (err instanceof DailyLimit) ended ||= "Today's quota for this model is used up. Everything so far is saved. Run the same command again tomorrow to go on, or use a paid key.";
        else if (err instanceof Unusable) ended ||= `The model can't be used right now: ${err.message}\nEverything so far is saved.`;
        else throw err;
      }
    }
  }
  // A fast key is only used well with several questions at the same time.
  await Promise.all(Array.from({ length: Math.min(8, Math.ceil(perMinute / 30)) }, work));
  return ended;
}

/** Puts the finished runs into the table in the main README. */
function updateReadme(runs: Run[]) {
  const text = readFileSync(README, "utf8");
  const [start, end] = ["<!-- evals:start -->", "<!-- evals:end -->"];
  if (!runs.length || !text.includes(start) || !text.includes(end)) return;
  const newline = text.includes("\r\n") ? "\r\n" : "\n";
  const middle = `${start}\n\n${overview(runs)}\n\n`.replaceAll("\n", newline);
  const next = text.slice(0, text.indexOf(start)) + middle + text.slice(text.indexOf(end));
  if (next !== text) writeFileSync(README, next);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
