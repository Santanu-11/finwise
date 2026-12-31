"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { messageOf, request } from "@/lib/client";
import { snappy } from "@/lib/motion";
import type { Turn } from "../hooks/useChat";
import Notice from "./Notice";
import { input, label, primary, textLink } from "./styles";

const REASONS = [
  { value: "wrong", name: "A figure is wrong" },
  { value: "unanswered", name: "It didn't answer my question" },
  { value: "unclear", name: "It's hard to understand" },
  { value: "other", name: "Something else" },
] as const;

const choice = "rounded-full border-2 px-4 py-1.5 font-semibold transition-colors";

/** Asks whether an answer helped. Question and answer are only sent along when the user ticks the box. */
export default function AnswerFeedback({ turn }: { turn: Turn }) {
  const [helpful, setHelpful] = useState<boolean | null>(null);
  const [reason, setReason] = useState<(typeof REASONS)[number]["value"] | null>(null);
  const [message, setMessage] = useState("");
  const [share, setShare] = useState(false);
  const [state, setState] = useState<"open" | "details" | "sent">("open");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send(rating: boolean, details = false) {
    setBusy(true);
    setError("");
    try {
      await request("/api/feedback", "POST", {
        kind: "answer",
        id: turn.key,
        helpful: rating,
        model: turn.stats?.model,
        tools: turn.stats?.tools.slice(0, 30),
        ...(details ? { reason: reason ?? undefined, message, shared: share ? { question: turn.question, answer: turn.answer.slice(0, 8000) } : undefined } : {}),
      });
      setHelpful(rating);
      setState(rating || details ? "sent" : "details");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {state === "sent" ? (
        <p role="status" className="text-body">
          {helpful ? "Thanks. Good to know that this helped." : "Thanks. This helps to make the answers better."}
        </p>
      ) : (
        <div role="group" aria-label="Was this helpful?" className="flex flex-wrap items-center gap-3">
          <span className="text-body">Was this helpful?</span>
          <button className={`${choice} border-ink/20 text-ink hover:border-ink/60`} disabled={busy} onClick={() => send(true)}>
            Yes
          </button>
          <button
            className={`${choice} ${state === "details" ? "border-ink bg-ink text-canvas" : "border-ink/20 text-ink hover:border-ink/60"}`}
            aria-pressed={state === "details"}
            disabled={busy}
            onClick={() => send(false)}
          >
            No
          </button>
        </div>
      )}

      {state === "details" && (
        <motion.form
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={snappy}
          className="space-y-4 rounded-2xl bg-canvas p-5"
          onSubmit={(e) => {
            e.preventDefault();
            void send(false, true);
          }}
        >
          <fieldset>
            <legend className={label}>What went wrong?</legend>
            <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {REASONS.map((r) => (
                <label key={r.value} className="flex items-center gap-3 py-1 text-ink">
                  <input type="radio" name={`reason-${turn.key}`} className="h-5 w-5 accent-action" checked={reason === r.value} onChange={() => setReason(r.value)} />
                  {r.name}
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <label htmlFor={`more-${turn.key}`} className={label}>
              What did you expect? (optional)
            </label>
            <textarea id={`more-${turn.key}`} className={`${input} h-24! py-2.5`} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} />
          </div>
          <label className="flex items-start gap-3 text-body">
            <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-action" checked={share} onChange={(e) => setShare(e.target.checked)} />
            Send my question and this answer along, with the amounts in it. Without them, nobody can see what you asked.
          </label>
          <div className="flex flex-wrap items-center gap-5">
            <button type="submit" className={primary} disabled={busy || (!reason && !message.trim() && !share)}>
              {busy ? "Sending…" : "Send"}
            </button>
            <button type="button" className={textLink} onClick={() => setState("sent")}>
              No details
            </button>
          </div>
        </motion.form>
      )}
      {error && <Notice>{error}</Notice>}
    </div>
  );
}
