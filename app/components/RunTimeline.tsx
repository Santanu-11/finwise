"use client";

import { motion } from "framer-motion";
import type { Span } from "@/lib/aiSpan";
import { fluid } from "@/lib/motion";

const colorOf = (s: Span) => (s.error ? "bg-bad" : s.kind === "model" ? "bg-link" : "bg-sun");
export const seconds = (ms: number) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`);
export const partName = (name: string) => name.replaceAll("_", " ");
const place = (s: Span, total: number) => ({ left: `${Math.min(99, (s.at / total) * 100)}%`, width: `max(4px, ${(s.ms / total) * 100}%)` });

/** The whole answer in one line: who worked when. */
export function TimelineStrip({ spans, total }: { spans: Span[]; total: number }) {
  return (
    <span className="relative block h-3 overflow-hidden rounded-full bg-hover" aria-hidden="true">
      {spans.map((s, i) => (
        <span key={i} className={`absolute inset-y-0 ${colorOf(s)}`} style={place(s, total)} />
      ))}
    </span>
  );
}

const REASONS: Record<string, string> = {
  refused: "Sent back to the model, because the request wasn't possible",
  failed: "The lookup failed",
  stopped: "Stopped by the user",
  TimeoutError: "Took too long",
  "429": "Out of quota",
  "503": "Overloaded",
};
export const reasonText = (error: string) => REASONS[error] ?? `Error ${error}`;

/** The same, one row per step, with what each one took. */
export default function RunTimeline({ spans, total }: { spans: Span[]; total: number }) {
  return (
    <ol className="space-y-2.5">
      {spans.map((s, i) => (
        <li key={i} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 sm:grid-cols-[13rem_1fr_5rem]">
          <span className="min-w-0 truncate text-base font-medium text-ink">{partName(s.name)}</span>
          <span className="relative order-last col-span-2 block h-3 rounded-full bg-hover sm:order-none sm:col-span-1" aria-hidden="true">
            <motion.span className={`absolute inset-y-0 origin-left rounded-full ${colorOf(s)}`} style={place(s, total)} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ ...fluid, delay: i * 0.06 }} />
          </span>
          <span className="text-right text-base text-body">{seconds(s.ms)}</span>
          {(s.error || s.input) && (
            <span className={`col-span-2 text-sm sm:col-start-2 ${s.error ? "text-bad" : "text-muted"}`}>
              {s.error ? reasonText(s.error) : `${s.input!.toLocaleString("en-IN")} tokens read, ${(s.output ?? 0).toLocaleString("en-IN")} written`}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}
