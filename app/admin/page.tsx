"use client";

import { useState } from "react";
import Link from "next/link";
import Choice from "../components/Choice";
import Notice from "../components/Notice";
import Page, { Loading } from "../components/Page";
import { partName } from "../components/RunTimeline";
import { card, heading, textLink } from "../components/styles";
import { useSignedIn } from "../hooks/useAccount";
import { useApi } from "../hooks/useApi";
import type { AdminView } from "@/lib/adminView";
import { messageOf, request } from "@/lib/client";

const KINDS = { answer: "About an answer", problem: "Problem", idea: "Idea", other: "Other" };
const REASONS = { wrong: "A figure is wrong", unanswered: "It didn't answer the question", unclear: "Hard to understand", other: "Something else" };
const when = (time: string) => new Date(time).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const share = (part: number, of: number) => (of ? `${Math.round((part / of) * 100)}%` : "–");

export default function AdminPage() {
  const { signedIn } = useSignedIn();
  const { data, error, loading, reload } = useApi<AdminView>("/api/admin", signedIn);
  const [failed, setFailed] = useState("");

  async function change(body: object) {
    setFailed("");
    try {
      await request("/api/admin", "PATCH", body);
      reload();
    } catch (err) {
      setFailed(messageOf(err));
    }
  }

  return (
    <Page
      title="Admin"
      intro="Who uses FinWise, what they say and what breaks. Never who wrote something."
      actions={
        <Link href="/ai" className={textLink}>
          AI activity
        </Link>
      }
    >
      {(error || failed) && <Notice>{error || failed}</Notice>}
      {loading && <Loading text="Loading the overview" />}
      {data && (
        <>
          <Overview data={data} />
          <Feedback items={data.feedback} onDone={(id, done) => change({ feedback: id, done })} />
          <Errors errors={data.errors} onFixed={(key) => change({ fixed: key })} />
        </>
      )}
    </Page>
  );
}

function Overview({ data: { people: p, answers: a } }: { data: AdminView }) {
  const rated = a.helpful + a.unhelpful;
  const figures = [
    { name: "Accounts", value: String(p.accounts), note: "without the demo" },
    { name: "Started", value: share(p.started, p.accounts), note: `${p.started} added an expense` },
    { name: "Came back", value: share(p.cameBack, p.started), note: `${p.cameBack} added some in a second week` },
    { name: "Active", value: String(p.active), note: "in the last 7 days" },
    { name: "Helpful answers", value: share(a.helpful, rated), note: `of ${rated} rated` },
  ];
  return (
    <section className={card} aria-label="Overview">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-7 lg:grid-cols-5">
        {figures.map((f) => (
          <div key={f.name}>
            <dt className="text-base text-muted">{f.name}</dt>
            <dd className="wide mt-1 text-3xl font-bold text-ink sm:text-4xl">{f.value}</dd>
            <dd className="mt-1 text-base leading-snug text-body">{f.note}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Feedback({ items, onDone }: { items: AdminView["feedback"]; onDone: (id: string, done: boolean) => void }) {
  const [show, setShow] = useState<"open" | "done">("open");
  const shown = items.filter((f) => f.done === (show === "done"));
  return (
    <section className={card}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className={heading}>Feedback</h2>
        <Choice label="Which feedback" value={show} onChange={setShow} options={[{ value: "open", name: "Open" }, { value: "done", name: "Done" }]} />
      </div>
      {shown.length === 0 && <p className="py-4 text-muted">{show === "open" ? "Nothing to look at." : "Nothing done yet."}</p>}
      <ul>
        {shown.map((f) => (
          <li key={f.id} className="flex flex-col gap-3 border-t border-line py-5 first:border-0 sm:flex-row sm:gap-6">
            <div className="min-w-0 flex-1 space-y-2">
              <p>
                <strong className="font-semibold text-ink">{f.reason ? REASONS[f.reason] : f.helpful === false ? "Not helpful" : KINDS[f.kind]}</strong>{" "}
                <span className="text-base text-muted">{when(f.createdAt)}</span>
              </p>
              {f.message && <p className="whitespace-pre-wrap break-words text-body">{f.message}</p>}
              {f.question && (
                <details className="text-body">
                  <summary className="cursor-pointer font-semibold text-link">Question and answer</summary>
                  <p className="mt-2 font-medium text-ink">{f.question}</p>
                  <p className="mt-2 whitespace-pre-wrap break-words">{f.answer}</p>
                </details>
              )}
              {f.kind === "answer" && f.model && (
                <p className="text-base text-muted">
                  {f.model}
                  {f.tools?.length ? `, used ${f.tools.map(partName).join(", ")}` : ", used no tool"}
                </p>
              )}
            </div>
            <button className={`${textLink} self-start`} onClick={() => onDone(f.id, !f.done)}>
              {f.done ? "Open again" : "Mark as done"}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Errors({ errors, onFixed }: { errors: AdminView["errors"]; onFixed: (key: string) => void }) {
  return (
    <section className={card}>
      <h2 className={`${heading} mb-4`}>Errors</h2>
      {errors.length === 0 && <p className="py-4 text-muted">Nothing has crashed in the last 90 days.</p>}
      <ul>
        {errors.map((e) => (
          <li key={e.key} className="flex flex-col gap-2 border-t border-line py-5 first:border-0 sm:flex-row sm:gap-6">
            <div className="min-w-0 flex-1">
              <p className="break-words font-semibold text-ink">{e.place}</p>
              <p className="break-words text-body">{e.message}</p>
              <p className="text-base text-muted">
                {e.count === 1 ? "Once" : `${e.count.toLocaleString("en-IN")} times`}, last on {when(e.lastSeen)}
              </p>
            </div>
            <button className={`${textLink} self-start`} onClick={() => onFixed(e.key)}>
              Mark as fixed
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
