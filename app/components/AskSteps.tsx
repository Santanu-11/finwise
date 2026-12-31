"use client";

import { AnimatePresence, motion } from "framer-motion";
import { fluid, snappy } from "@/lib/motion";
import type { Step } from "../hooks/useChat";

const COLORS = ["#e0218a", "#ffc233", "#00a3bf", "#8a79dc", "#7fb935", "#f0643c"];

/** What the agent looked up. Each lookup is a stream that joins the answer below it. */
export default function AskSteps({ steps, running }: { steps: Step[]; running: boolean }) {
  return (
    <ol className="space-y-1">
      <AnimatePresence initial={false}>
        {steps.map((s, i) => (
          <motion.li key={s.id} layout="position" initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} transition={fluid} className="flex gap-3">
            <Stream color={COLORS[i % COLORS.length]} moving={s.state === "running"} />
            <div className="min-w-0 flex-1 pb-3 pt-0.5">
              <p className={`font-medium ${s.state === "failed" ? "text-bad" : "text-body"}`}>
                {s.label}
                {s.state === "failed" && " (this didn't work)"}
              </p>
              {!running && s.facts.length > 0 && (
                <dl className="mt-2 grid gap-x-8 gap-y-1 text-base sm:grid-cols-2">
                  {s.facts.map((f, j) => (
                    <div key={j} className="flex justify-between gap-4 border-b border-line py-1">
                      <dt className="min-w-0 text-muted">{f.label}</dt>
                      <dd className="shrink-0 font-semibold text-ink">{f.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          </motion.li>
        ))}
        {running && (
          <motion.li key="next" layout="position" className="flex gap-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={snappy}>
            <Stream color="var(--line-strong)" moving />
            <p className="pb-3 pt-0.5 text-muted">{steps.length === 0 ? "Working out what to look up…" : "Putting it together…"}</p>
          </motion.li>
        )}
      </AnimatePresence>
    </ol>
  );
}

function Stream({ color, moving }: { color: string; moving: boolean }) {
  return (
    <div className="relative w-5 shrink-0" aria-hidden="true">
      <svg className="absolute inset-0 h-full w-full overflow-visible" fill="none" strokeLinecap="round">
        <motion.line x1="10" y1="8" x2="10" y2="100%" stroke={color} strokeWidth="8" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={fluid} />
        {moving && <line x1="10" y1="8" x2="10" y2="100%" stroke="#fff" strokeOpacity="0.85" strokeWidth="3" className="flow" style={{ "--flow-time": "0.9s" } as React.CSSProperties} />}
      </svg>
    </div>
  );
}
