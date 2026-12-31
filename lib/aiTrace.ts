import { lt, sql } from "drizzle-orm";
import { aiRuns } from "@/db/schema";
import { costOf } from "./aiPrices";
import { shortReason, type Span } from "./aiSpan";
import { db, withoutValues } from "./db";

export type Feature = "ask" | "insights";
type Ending = { status: "done" | "failed" | "stopped"; unsupported?: number; corrections?: number; error?: unknown };

const KEEP_DAYS = 90;

/**
 * Follows one AI request and saves it when it ends. It says what happened and
 * never what was said: no question, no answer, no arguments of a tool.
 */
export function startTrace(userId: string, feature: Feature) {
  const started = Date.now();
  const spans: Span[] = [];
  let settle: () => void;
  /** Resolves once it is saved, so the server isn't shut down before that. */
  const saved = new Promise<void>((resolve) => (settle = resolve));

  return {
    saved,
    onSpan: (span: Span) => void spans.push(span),
    async end({ status, unsupported = 0, corrections = 0, error }: Ending) {
      const calls = spans.filter((s) => s.kind === "model");
      const day = new Date(started).toISOString().slice(0, 10);
      const costs = calls.map((s) => costOf(s.name, { input: s.input ?? 0, output: s.output ?? 0 }, day));
      try {
        await db()
          .insert(aiRuns)
          .values({
            userId,
            feature,
            status,
            model: calls.at(-1)?.name ?? "none",
            fellBack: new Set(calls.map((s) => s.name)).size > 1,
            steps: calls.length,
            inputTokens: calls.reduce((t, s) => t + (s.input ?? 0), 0),
            outputTokens: calls.reduce((t, s) => t + (s.output ?? 0), 0),
            costUsd: costs.includes(null) ? null : costs.reduce<number>((t, c) => t + (c ?? 0), 0),
            ms: Date.now() - started,
            unsupported,
            corrections,
            error: error === undefined ? null : shortReason(error),
            spans,
          });
      } catch (err) {
        // An answer is never lost because its trace couldn't be saved.
        const cause = withoutValues(err);
        console.error("The AI activity couldn't be saved:", (cause as { code?: string })?.code === "42P01" ? "the table is missing. Run: npm run db:migrate" : cause);
      } finally {
        settle();
      }
    },
  };
}

export const deleteOldTraces = () => db().delete(aiRuns).where(lt(aiRuns.createdAt, sql`now() - make_interval(days => ${KEEP_DAYS})`));
