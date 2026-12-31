"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { fluid, snappy } from "@/lib/motion";
import { useChat, type Turn } from "../hooks/useChat";
import AnswerFeedback from "./AnswerFeedback";
import AnswerText from "./AnswerText";
import AskChange from "./AskChange";
import AskSteps from "./AskSteps";
import Notice from "./Notice";
import { card, secondary, textLink } from "./styles";

export default function AskTurn({ turn }: { turn: Turn }) {
  const { retry, confirm, dismiss, busy } = useChat();
  const [open, setOpen] = useState(false);
  const running = turn.state === "running";
  const hasFacts = turn.steps.some((s) => s.facts.length > 0);

  return (
    <div className="space-y-4">
      <motion.h2
        className="ml-auto w-fit max-w-[88%] rounded-3xl rounded-br-md bg-ink px-5 py-3 text-lg font-medium text-canvas"
        initial={{ opacity: 0, y: 40, scale: 0.9 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={snappy}
      >
        {turn.question}
      </motion.h2>

      <motion.div layout="position" className={`${card} space-y-5`} aria-live="polite" aria-busy={running} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={fluid}>
        {running && <AskSteps steps={turn.steps} running={!turn.answer} />}
        {turn.answer && <AnswerText text={turn.answer} />}

        {turn.changes.map((c, i) => (
          <AskChange key={i} change={c} ready={!running} onConfirm={() => confirm(turn, i)} onDismiss={() => dismiss(turn, i)} />
        ))}

        {turn.stats && turn.stats.unsupported.length > 0 && (
          <p className="rounded-2xl bg-hover px-4 py-3 text-base text-body">
            <strong className="font-semibold text-warn">Check this yourself:</strong> {turn.stats.unsupported.join(", ")}{" "}
            {turn.stats.unsupported.length > 1 ? "aren't figures" : "isn't a figure"} from your data. The AI worked {turn.stats.unsupported.length > 1 ? "them" : "it"} out.
          </p>
        )}
        {turn.state === "stopped" && <p className="text-muted">You stopped this answer.</p>}
        {turn.state === "failed" && <Notice>{turn.error}</Notice>}
        {(turn.state === "failed" || turn.state === "stopped") && (
          <button className={secondary} disabled={busy} onClick={() => retry(turn)}>
            Ask again
          </button>
        )}

        {turn.state === "done" && (
          <div className="border-t border-line pt-4">
            <AnswerFeedback key={turn.key} turn={turn} />
          </div>
        )}

        {turn.state === "done" && hasFacts && (
          <div className="border-t border-line pt-4">
            <button className={textLink} aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? "Hide how I worked this out" : "How I worked this out"}
            </button>
            {open && (
              <motion.div className="pt-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                <AskSteps steps={turn.steps} running={false} />
                {turn.stats && (
                  <p className="pt-1 text-base text-muted">
                    Answered in {(turn.stats.ms / 1000).toFixed(1)} seconds by {turn.stats.model}, with {(turn.stats.usage.input + turn.stats.usage.output).toLocaleString("en-IN")} tokens.
                  </p>
                )}
              </motion.div>
            )}
          </div>
        )}
      </motion.div>
    </div>
  );
}
