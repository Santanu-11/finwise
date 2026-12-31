import type { z } from "zod";
import { shortReason, type Span } from "../aiSpan";
import { isNamedAmount, unsupportedAmounts } from "./grounding";
import { systemPrompt } from "./prompt";
import { TOOL_SPECS, TOOLS, ToolError } from "./tools";
import type { AgentEvent, Message, Model, ToolCall, ToolContext, ToolOutput, ToolResult, Usage } from "./types";

/** In the last step the model gets no tools, so it has to answer with what it has. */
export const MAX_STEPS = 6;
const MAX_CALLS_PER_STEP = 6;

export class EmptyAnswer extends Error {}

type Question = {
  /** The first one answers. The others take over when it fails. */
  models: Model[];
  /** Earlier questions and answers, and the new question at the end. */
  messages: Message[];
  ctx: ToolContext;
  signal: AbortSignal;
  /** False when another model would fail in the same way. */
  worthRetrying?: (err: unknown) => boolean;
  /** Hears about every model call and every tool, for the AI activity page. */
  onSpan?: (span: Span) => void;
};

/**
 * Now and then a model sends only “_” or “Preferences:” and stops. A short answer
 * such as “Yes.” or “₹500” is fine, so a figure or the end of a sentence is enough.
 */
export const isBrokenReply = (text: string) => !/\p{N}/u.test(text) && !/[.!?।…]["”)*]*$/.test(text.trim()) && (text.match(/\p{L}/gu)?.length ?? 0) < 25;
/** Nothing in it that could be an answer, also after asking again. */
const isUnusable = (text: string) => !/[\p{L}\p{N}]/u.test(text) || text.trim().endsWith(":");

/** Answers one question: asks the model, runs the tools it wants, and repeats until it answers. */
export async function* runAgent({ models, messages, ctx, signal, worthRetrying = () => true, onSpan = () => {} }: Question): AsyncGenerator<AgentEvent> {
  // A model that takes over asks for the same things again, which then cost nothing.
  const cache = new Map<string, Promise<ToolOutput>>();
  const began = Date.now();
  const report = (span: Omit<Span, "at">) => onSpan({ ...span, at: Date.now() - began - span.ms });
  for (const [i, model] of models.entries()) {
    try {
      return yield* answerWith(model, messages, ctx, signal, cache, report);
    } catch (err) {
      if (signal.aborted || i === models.length - 1 || !worthRetrying(err)) throw err;
      console.warn(`${model.name} failed, ${models[i + 1].name} starts over:`, err instanceof Error ? err.name : "unknown error");
      yield { type: "restart" };
    }
  }
}

async function* answerWith(model: Model, messages: Message[], ctx: ToolContext, outer: AbortSignal, cache: Map<string, Promise<ToolOutput>>, report: (span: Omit<Span, "at">) => void): AsyncGenerator<AgentEvent> {
  const started = Date.now();
  const signal = AbortSignal.any([outer, AbortSignal.timeout(model.timeoutMs)]);
  const session = model.start(systemPrompt(ctx), messages, TOOL_SPECS);
  const usage: Usage = { input: 0, output: 0 };
  const used: string[] = [];
  const seen: unknown[] = messages.map((m) => m.text);
  const proposed = new Set<string>();
  let results: ToolResult[] = [];
  let answer = "";
  let step = 0;
  let remark: string | undefined;
  let corrected = false;
  let repeated = false;
  const said = messages.filter((m) => m.role === "user").map((m) => m.text);

  while (step < MAX_STEPS) {
    step++;
    let text = "";
    const calls: ToolCall[] = [];
    const asked = Date.now();
    const tokens: Usage = { input: 0, output: 0 };
    let failure: unknown;
    try {
      for await (const event of session.step(results, step < MAX_STEPS, signal, remark)) {
        signal.throwIfAborted();
        if (event.type === "text") {
          text += event.text;
          yield { type: "text", step, text: event.text };
        } else if (event.type === "call") {
          calls.push(event.call);
        } else {
          tokens.input += event.usage.input;
          tokens.output += event.usage.output;
        }
      }
    } catch (err) {
      failure = err;
      throw err;
    } finally {
      usage.input += tokens.input;
      usage.output += tokens.output;
      report({ kind: "model", name: model.name, ms: Date.now() - asked, ...tokens, ...(failure ? { error: outer.aborted ? "stopped" : shortReason(failure) } : {}) });
    }
    if (text.trim()) answer = text;
    if (step === MAX_STEPS) break;
    results = [];
    remark = undefined;
    if (calls.length === 0) {
      if (isBrokenReply(answer) && !repeated) {
        repeated = true;
        remark = "Your reply was cut off. Write the whole answer to my question again.";
        continue;
      }
      // One chance to correct amounts that came from nowhere. If it fails, the user is told.
      const invented = unsupportedAmounts(answer, seen);
      if (corrected || invented.length === 0) break;
      corrected = true;
      remark = `These amounts aren't in any result: ${invented.join(", ")}. Write the whole answer again. Copy every amount exactly as a tool returned it, look it up, or leave it out. Don't mention this correction.`;
      continue;
    }

    const isNamed = (amount: number) => isNamedAmount(amount, said, seen);
    const running = calls.map((call, i) => (i < MAX_CALLS_PER_STEP ? prepare(call, ctx, cache, isNamed) : { error: "Too many calls at once. Ask for less." }));
    for (const [i, r] of running.entries()) if (!("error" in r)) yield { type: "tool", id: used.length + i, label: r.label };
    for (const [i, r] of running.entries()) {
      const call = calls[i];
      const id = used.length;
      used.push(call.name);
      if ("error" in r) {
        report({ kind: "tool", name: Object.hasOwn(TOOLS, call.name) ? call.name : "unknown", ms: 0, error: "refused" });
        results.push({ ...call, response: { error: r.error } });
        continue;
      }
      const outcome = await r.outcome;
      report({ kind: "tool", name: call.name, ms: outcome.ms, ...("error" in outcome ? { error: outcome.retry ? "refused" : "failed" } : {}) });
      signal.throwIfAborted();
      yield { type: "tool_done", id, ok: "output" in outcome, ...("error" in outcome && outcome.retry ? { retried: true } : {}), facts: "output" in outcome ? outcome.output.facts : [], ms: outcome.ms };
      if ("error" in outcome) {
        results.push({ ...call, response: { error: outcome.error } });
        continue;
      }
      const { result, proposal } = outcome.output;
      seen.push(result);
      results.push({ ...call, response: result });
      // The same change asked for twice is one card, not two.
      const key = JSON.stringify(proposal?.action);
      if (proposal && !proposed.has(key)) {
        proposed.add(key);
        seen.push(proposal);
        yield { type: "proposal", proposal };
      }
    }
  }

  if (isUnusable(answer)) throw new EmptyAnswer("The model gave no answer");
  yield { type: "done", stats: { model: model.name, steps: step, tools: used, usage, ms: Date.now() - started, corrections: Number(corrected) + Number(repeated), unsupported: unsupportedAmounts(answer, seen) } };
}

/** Checks a call and starts it. Whatever goes wrong becomes a message for the model, which can then try again. */
function prepare(call: ToolCall, ctx: ToolContext, cache: Map<string, Promise<ToolOutput>>, isNamed: (amount: number) => boolean) {
  const tool = Object.hasOwn(TOOLS, call.name) ? TOOLS[call.name] : null;
  if (!tool) return { error: `There is no tool called ${call.name}` };
  // Silently ignoring an option would make the model believe that it worked.
  const known = Object.keys((tool.input as z.ZodObject).shape);
  const extra = Object.keys(call.args ?? {}).filter((key) => !known.includes(key));
  if (extra.length) return { error: `There is no option called ${extra.join(", ")}. The options are: ${known.join(", ") || "none"}` };
  const input = tool.input.safeParse(call.args ?? {});
  if (!input.success) return { error: input.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ") };

  const amount = tool.changes?.(input.data);
  if (amount !== undefined && !isNamed(amount)) return { error: "The user never said this amount, and no result has it. If it depends on another figure, look that up first. Otherwise ask the user, and prepare nothing until they have answered." };

  const started = Date.now();
  const key = `${call.name} ${JSON.stringify(input.data)}`;
  const output = cache.get(key) ?? tool.run(input.data, ctx);
  cache.set(key, output);
  const outcome = output.then(
    (output) => ({ output, ms: Date.now() - started }),
    (err: unknown) => {
      cache.delete(key);
      if (!(err instanceof ToolError)) console.error(`Tool ${call.name} failed:`, err instanceof Error ? err.name : err);
      const retry = err instanceof ToolError;
      return { retry, error: retry ? err.message : "This couldn't be looked up right now", ms: Date.now() - started };
    }
  );
  return { label: tool.label(input.data, ctx), outcome };
}
