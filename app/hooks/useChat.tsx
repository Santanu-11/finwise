"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import type { AgentEvent, AgentStats, Fact, Proposal } from "@/lib/agent/types";
import { messageOf, newId, request, requestStream } from "@/lib/client";
import { todayLocal } from "@/lib/dates";

export type Step = { id: number; label: string; state: "running" | "done" | "failed"; facts: Fact[] };
export type Change = Proposal & { state: "open" | "saving" | "done" | "dismissed"; error: string; request: string };
export type Turn = {
  id: number;
  /** Belongs to this answer for its feedback and its changes. */
  key: string;
  question: string;
  state: "running" | "done" | "stopped" | "failed";
  steps: Step[];
  answer: string;
  /** The step of the agent that wrote `answer`. */
  answerStep: number;
  changes: Change[];
  stats: AgentStats | null;
  error: string;
};

type Chat = {
  turns: Turn[];
  busy: boolean;
  ask: (question: string) => void;
  stop: () => void;
  retry: (turn: Turn) => void;
  clear: () => void;
  confirm: (turn: Turn, index: number) => void;
  dismiss: (turn: Turn, index: number) => void;
};

const ChatContext = createContext<Chat | null>(null);
const fresh = { state: "running", steps: [], answer: "", answerStep: 0, changes: [], stats: null, error: "" } as const;
let lastId = 0;

function apply(turn: Turn, event: AgentEvent): Turn {
  switch (event.type) {
    case "tool":
      return { ...turn, steps: [...turn.steps, { id: event.id, label: event.label, state: "running", facts: [] }] };
    case "tool_done":
      if (event.retried) return { ...turn, steps: turn.steps.filter((s) => s.id !== event.id) };
      return { ...turn, steps: turn.steps.map((s) => (s.id === event.id ? { ...s, state: event.ok ? "done" : "failed", facts: event.facts } : s)) };
    case "proposal":
      return { ...turn, changes: [...turn.changes, { ...event.proposal, state: "open", error: "", request: newId() }] };
    case "text":
      return { ...turn, answerStep: event.step, answer: (event.step === turn.answerStep ? turn.answer : "") + event.text };
    case "restart":
      return { ...turn, ...fresh, steps: [], changes: [] };
    case "done":
      return { ...turn, state: "done", stats: event.stats };
    case "error":
      return { ...turn, state: "failed", error: event.message, changes: [] };
  }
}

const outcome = (c: Change) => `“${c.title}”: ${c.state === "done" ? "the user confirmed it, so it is done" : c.state === "dismissed" ? "the user declined it" : "not confirmed yet"}`;

/** Keeps the conversation while the user visits other pages. It is gone after a reload and is never saved. */
export function ChatProvider({ children }: { children: React.ReactNode }) {
  const owner = useSession().data?.user?.email ?? "";
  const [chat, setChat] = useState<{ owner: string; turns: Turn[] }>({ owner: "", turns: [] });
  const running = useRef<AbortController | null>(null);
  // Somebody else signed in: they start with an empty chat.
  const turns = useMemo(() => (chat.owner === owner ? chat.turns : []), [chat, owner]);
  const busy = turns.some((t) => t.state === "running");

  const update = useCallback((id: number, change: (turn: Turn) => Turn) => setChat((c) => ({ ...c, turns: c.turns.map((t) => (t.id === id ? change(t) : t)) })), []);

  const ask = useCallback(
    async (question: string, earlier = turns) => {
      running.current?.abort();
      const controller = (running.current = new AbortController());
      const id = ++lastId;
      setChat({ owner, turns: [...earlier, { id, key: newId(), question, ...fresh, steps: [], changes: [] }] });
      const history = earlier
        .filter((t) => t.state === "done")
        .slice(-6)
        .map((t) => ({ question: t.question, answer: t.answer.slice(0, 4000), outcomes: t.changes.slice(0, 10).map((c) => outcome(c).slice(0, 300)) }));
      try {
        await requestStream<AgentEvent>("/api/ask", { question, history, today: todayLocal() }, controller.signal, (event) => update(id, (t) => apply(t, event)));
        // The connection closed without an ending, for example when the server ran out of time.
        update(id, (t) => (t.state === "running" ? { ...t, state: "failed", error: "The answer stopped halfway. Please try again.", changes: [] } : t));
      } catch (err) {
        update(id, (t) => (controller.signal.aborted ? { ...t, state: "stopped" } : { ...t, state: "failed", error: messageOf(err), changes: [] }));
      }
    },
    [turns, owner, update]
  );

  const setChange = useCallback(
    (turn: Turn, index: number, change: Partial<Change>) => update(turn.id, (t) => ({ ...t, changes: t.changes.map((c, i) => (i === index ? { ...c, ...change } : c)) })),
    [update]
  );

  const value = useMemo<Chat>(
    () => ({
      turns,
      busy,
      ask: (question) => void ask(question),
      stop: () => running.current?.abort(),
      retry: (turn) => void ask(turn.question, turns.filter((t) => t.id !== turn.id)),
      clear: () => {
        running.current?.abort();
        setChat({ owner, turns: [] });
      },
      confirm: async (turn, index) => {
        setChange(turn, index, { state: "saving", error: "" });
        try {
          await request("/api/ask/confirm", "POST", { ...turn.changes[index].action, request: turn.changes[index].request });
          setChange(turn, index, { state: "done" });
        } catch (err) {
          setChange(turn, index, { state: "open", error: messageOf(err) });
        }
      },
      dismiss: (turn, index) => setChange(turn, index, { state: "dismissed" }),
    }),
    [turns, busy, ask, owner, setChange]
  );
  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat() {
  const chat = useContext(ChatContext);
  if (!chat) throw new Error("useChat needs a ChatProvider");
  return chat;
}
