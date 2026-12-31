"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import AskTurn from "../components/AskTurn";
import Icon from "../components/Icon";
import Page from "../components/Page";
import { primary, secondary, textLink } from "../components/styles";
import { useSignedIn } from "../hooks/useAccount";
import { useChat } from "../hooks/useChat";
import { fluid } from "@/lib/motion";

const EXAMPLES = [
  { text: "Why did I spend more or less last month?", color: "#e0218a" },
  { text: "Will I stay within my budgets this month?", color: "#ffc233" },
  { text: "Can I afford something for 40,000 in three months?", color: "#00a3bf" },
  { text: "What were my five biggest expenses this year?", color: "#8a79dc" },
];

export default function AskPage() {
  const { signedIn } = useSignedIn();
  const { turns, busy, ask, stop, clear } = useChat();
  const [text, setText] = useState("");
  const latest = useRef<HTMLDivElement>(null);
  const lastId = turns.at(-1)?.id;

  // The new question moves to the top, so the answer has room to grow below it.
  useEffect(() => {
    if (lastId) latest.current?.scrollIntoView({ block: "start" });
  }, [lastId]);

  function send() {
    const question = text.trim();
    if (!question || busy || !signedIn) return;
    ask(question);
    setText("");
  }

  return (
    <Page
      narrow
      title="Ask your money"
      intro="Ask in your own words. The answer comes from your own figures, and you can see which ones were used."
      actions={
        turns.length > 0 && (
          <button className={secondary} onClick={clear}>
            New chat
          </button>
        )
      }
    >
      {turns.length === 0 && (
        <ul className="-mx-3">
          {EXAMPLES.map((e, i) => (
            <motion.li key={e.text} initial={{ opacity: 0, x: -40 }} animate={{ opacity: 1, x: 0 }} transition={{ ...fluid, delay: 0.07 * i }}>
              <button
                disabled={!signedIn}
                onClick={() => ask(e.text)}
                className="group flex w-full items-center gap-4 rounded-2xl px-3 py-3 text-left text-xl font-medium leading-snug text-ink transition-colors hover:bg-hover"
              >
                <span className="w-14 shrink-0" aria-hidden="true">
                  <span className="block h-3 w-7 rounded-full transition-[width] duration-300 group-hover:w-14 group-focus-visible:w-14" style={{ background: e.color }} />
                </span>
                {e.text}
              </button>
            </motion.li>
          ))}
        </ul>
      )}

      {turns.map((t, i) => (
        <div key={t.id} ref={i === turns.length - 1 ? latest : undefined} className={`scroll-mt-24 ${i === turns.length - 1 && turns.length > 1 ? "min-h-[calc(100dvh-20rem)]" : ""}`}>
          <AskTurn turn={t} />
        </div>
      ))}

      <form
        className="sticky bottom-20 z-30 lg:bottom-4"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <div className="flex items-end gap-2 rounded-[1.75rem] border border-line-strong bg-field p-2 pl-5 shadow-[0_12px_40px_-12px_rgb(2_24_30/0.35)] transition-[border-color,box-shadow] focus-within:border-link focus-within:ring-4 focus-within:ring-link/20">
          <textarea
            aria-label="Your question"
            placeholder="Type a question"
            rows={1}
            maxLength={500}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
              e.preventDefault();
              send();
            }}
            className="field-sizing-content max-h-40 min-h-11 w-full resize-none bg-transparent py-2.5 text-ink outline-none placeholder:text-muted"
          />
          {busy ? (
            <button type="button" className={secondary} onClick={stop}>
              Stop
            </button>
          ) : (
            <button className={primary} disabled={!text.trim() || !signedIn}>
              <Icon name="ask" />
              Ask
            </button>
          )}
        </div>
      </form>
      <p className="text-base text-muted">
        To answer, Google&apos;s Gemini gets the figures it needs from your account, including the notes of the expenses it looks at. It never gets your name or email, and it can&apos;t change anything unless you press the button.{" "}
        <Link href="/ai" className={textLink}>
          See how fast and how reliable it is
        </Link>
      </p>
    </Page>
  );
}
