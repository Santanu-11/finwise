"use client";

import { motion } from "framer-motion";
import { snappy } from "@/lib/motion";
import type { Change } from "../hooks/useChat";
import { primary, secondary } from "./styles";

/** A change the agent prepared. Its figures come from the server's checks, not from the model's text. */
export default function AskChange({ change, ready, onConfirm, onDismiss }: { change: Change; ready: boolean; onConfirm: () => void; onDismiss: () => void }) {
  if (change.state === "done" || change.state === "dismissed") {
    const done = change.state === "done";
    return (
      <motion.p role="status" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={snappy} className={`flex items-center gap-3 rounded-2xl px-5 py-3.5 font-medium ${done ? "bg-good-soft text-good" : "bg-hover text-body"}`}>
        {done && (
          <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <motion.path d="M5 13l4.500 4.500L19 7" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.35, delay: 0.1 }} />
          </svg>
        )}
        <span>{done ? change.done : `Not changed: ${change.title}`}</span>
      </motion.p>
    );
  }
  return (
    <motion.section aria-label={change.title} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={snappy} className="rounded-2xl border-2 border-sun p-5">
      <h3 className="wide text-lg font-semibold text-ink">{change.title}</h3>
      <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2">
        {change.details.map((d) => (
          <div key={d.label}>
            <dt className="text-base text-muted">{d.label}</dt>
            <dd className="font-semibold text-ink">{d.value}</dd>
          </div>
        ))}
      </dl>
      {change.error && (
        <p role="alert" className="mt-3 font-medium text-bad">
          {change.error}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        <button className={primary} onClick={onConfirm} disabled={!ready || change.state === "saving"}>
          {change.state === "saving" ? "Saving…" : change.button}
        </button>
        <button className={secondary} onClick={onDismiss} disabled={!ready || change.state === "saving"}>
          Don&apos;t change
        </button>
      </div>
    </motion.section>
  );
}
