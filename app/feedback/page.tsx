"use client";

import { useState } from "react";
import Choice from "../components/Choice";
import Notice from "../components/Notice";
import Page from "../components/Page";
import { card, input, label, primary } from "../components/styles";
import { useSignedIn } from "../hooks/useAccount";
import { messageOf, request, requestIds } from "@/lib/client";

type Kind = "problem" | "idea" | "other";
const QUESTIONS: Record<Kind, string> = {
  problem: "What did you do, and what happened?",
  idea: "What would you like to do that you can't do now?",
  other: "What would you like to say?",
};

export default function FeedbackPage() {
  const { signedIn } = useSignedIn();
  const [kind, setKind] = useState<Kind>("problem");
  const [message, setMessage] = useState("");
  const [ids] = useState(requestIds);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNote(null);
    try {
      const body = { kind, message };
      await request("/api/feedback", "POST", { ...body, id: ids.of(body) });
      ids.done();
      setMessage("");
      setNote({ tone: "success", text: "Thanks, your feedback was sent." });
    } catch (err) {
      setNote({ tone: "error", text: messageOf(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title="Feedback" intro="Tell us what doesn't work and what's missing. Somebody reads every message." narrow>
      <form onSubmit={send} className={`${card} space-y-5`}>
        <div className="w-fit max-w-full">
          <Choice
            label="What is it about?"
            value={kind}
            onChange={setKind}
            options={[
              { value: "problem", name: "A problem" },
              { value: "idea", name: "An idea" },
              { value: "other", name: "Other" },
            ]}
          />
        </div>
        <div>
          <label htmlFor="feedback-message" className={label}>
            {QUESTIONS[kind]}
          </label>
          <textarea id="feedback-message" className={`${input} h-40! py-2.5`} required minLength={3} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} />
        </div>
        <button type="submit" className={primary} disabled={busy || !signedIn}>
          {busy ? "Sending…" : "Send feedback"}
        </button>
        {note && <Notice tone={note.tone}>{note.text}</Notice>}
      </form>
    </Page>
  );
}
