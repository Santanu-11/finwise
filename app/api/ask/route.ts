import { after } from "next/server";
import { startTrace } from "@/lib/aiTrace";
import { fail, withUser } from "@/lib/api";
import { financeData } from "@/lib/agent/data";
import { geminiModel } from "@/lib/agent/gemini";
import { EmptyAnswer, runAgent } from "@/lib/agent/loop";
import type { AgentEvent, Message } from "@/lib/agent/types";
import { addDays } from "@/lib/dates";
import { FALLBACK_MODEL, GEMINI_MODEL, geminiReason, hasGeminiKey, isBusy, isRefused } from "@/lib/gemini";
import { clientIp, LIMITS, returnAttempt, takeAttempt } from "@/lib/rateLimit";
import { askSchema, firstIssue } from "@/lib/validation";

export const maxDuration = 60;

/** Answers a question about the user's money. Sends one JSON object per line while it works. */
export const POST = withUser(async (req, user) => {
  const body = askSchema.safeParse(await req.json());
  if (!body.success) return fail(400, firstIssue(body.error));
  const { question, history, today } = body.data;

  // "Today" is the user's own date, which can only be a day away from the server's.
  const serverDay = new Date().toISOString().slice(0, 10);
  if (today < addDays(serverDay, -1) || today > addDays(serverDay, 1)) return fail(400, "Check the date on your device");

  if (!hasGeminiKey()) return fail(503, "Ask isn't set up yet: GEMINI_API_KEY is missing");
  // Everyone who tries the demo shares one account, so there each visitor is counted instead.
  const who = user.isDemo ? `demo:${clientIp(req.headers.get("x-forwarded-for"))}` : user.id;
  if (!(await takeAttempt("askPerUser", who))) {
    return fail(429, `You've used all ${LIMITS.askPerUser.max} questions for today. Please try again tomorrow.`);
  }
  if (!(await takeAttempt("askTotal", "all"))) {
    await returnAttempt("askPerUser", who);
    return fail(429, "Ask has reached today's limit. Please try again tomorrow.");
  }

  const messages: Message[] = [];
  let news = "";
  for (const turn of history) {
    messages.push({ role: "user", text: news + turn.question }, { role: "model", text: turn.answer });
    news = turn.outcomes.length ? `(What happened since: ${turn.outcomes.join("; ")})\n\n` : "";
  }
  messages.push({ role: "user", text: news + question });

  // Together these have to stay under the 60 seconds that the route may take.
  const models = [geminiModel(GEMINI_MODEL, 32_000)];
  if (FALLBACK_MODEL !== GEMINI_MODEL) models.push(geminiModel(FALLBACK_MODEL, 24_000));

  const stopped = new AbortController();
  const encoder = new TextEncoder();
  const trace = startTrace(user.id, "ask");
  after(() => trace.saved);
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: AgentEvent) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      try {
        const ctx = { data: financeData(user.id, user.money), today, currency: user.money.currency };
        const signal = AbortSignal.any([req.signal, stopped.signal]);
        for await (const event of runAgent({ models, messages, ctx, signal, worthRetrying: (err) => !isRefused(err), onSpan: trace.onSpan })) {
          send(event);
          if (event.type === "done") void trace.end({ status: "done", unsupported: event.stats.unsupported.length, corrections: event.stats.corrections });
        }
      } catch (err) {
        // Nobody is listening any more.
        if (stopped.signal.aborted || req.signal.aborted) return void trace.end({ status: "stopped" });
        void trace.end({ status: "failed", error: err });
        console.error("Ask failed:", geminiReason(err));
        await returnAttempt("askPerUser", who).catch(() => {});
        send({
          type: "error",
          message: isBusy(err)
            ? "Google's AI is very busy right now. Please try again in a few minutes."
            : err instanceof EmptyAnswer
              ? "The AI didn't find an answer. Try asking it in another way."
              : "The AI service didn't give a usable answer. Please try again in a minute.",
        });
      }
      controller.close();
    },
    cancel: () => stopped.abort(),
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" },
  });
});
