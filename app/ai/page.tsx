"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import type { AiActivity, RecentRun } from "@/lib/aiActivity";
import { fluid } from "@/lib/motion";
import Choice from "../components/Choice";
import Notice from "../components/Notice";
import Page, { Loading } from "../components/Page";
import RunTimeline, { partName, reasonText, seconds, TimelineStrip } from "../components/RunTimeline";
import { card, heading, primary } from "../components/styles";
import { useSignedIn } from "../hooks/useAccount";
import { useApi } from "../hooks/useApi";

const dollars = (n: number) => `$${n === 0 || n >= 1 ? n.toFixed(2) : n.toPrecision(2)}`;
const share = (part: number, of: number) => `${Math.round((part / of) * 100)}%`;
const FEATURES = { ask: "Ask", insights: "Insights" };

export default function AiPage() {
  const { signedIn } = useSignedIn();
  const [days, setDays] = useState<"7" | "30">("7");
  const [who, setWho] = useState<"me" | "everyone">("me");
  const offset = -new Date().getTimezoneOffset();
  const { data, error, loading } = useApi<AiActivity>(`/api/ai-runs?days=${days}&offset=${offset}${who === "everyone" ? "&everyone=1" : ""}`, signedIn);

  return (
    <Page
      title="AI activity"
      intro="How fast, how reliable and how expensive the AI is. Only what happened is recorded, never what you asked."
      actions={
        <div className="flex flex-wrap gap-3">
          {data?.admin && <Choice label="Whose requests" value={who} onChange={setWho} options={[{ value: "me", name: "Only mine" }, { value: "everyone", name: "Everyone" }]} />}
          <Choice label="Period" value={days} onChange={setDays} options={[{ value: "7", name: "7 days" }, { value: "30", name: "30 days" }]} />
        </div>
      }
    >
      {error && <Notice>{error}</Notice>}
      {loading && <Loading text="Loading the AI activity" />}
      {data && data.total.requests === 0 && (
        <div className={`${card} text-center`}>
          <p className="mx-auto max-w-md text-lg text-body">Nothing to show for these {days} days yet. Every question you ask and every analysis you start appears here.</p>
          <Link href="/ask" className={`${primary} mt-5`}>
            Ask a question
          </Link>
        </div>
      )}
      {data && data.total.requests > 0 && (
        <>
          <Totals total={data.total} />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Days days={data.days} />
            <Parts parts={data.parts} />
          </div>
          <Recent runs={data.recent} />
        </>
      )}
    </Page>
  );
}

function Totals({ total: t }: { total: AiActivity["total"] }) {
  const finished = t.done + t.failed;
  const priced = t.requests - t.unpriced;
  const figures = [
    { name: "Answered", value: finished ? share(t.done, finished) : "–", note: `${t.done} of ${finished} requests` },
    { name: "Usual time", value: t.medianMs === null ? "–" : seconds(t.medianMs), note: t.slowMs === null ? "" : `1 in 20 takes over ${seconds(t.slowMs)}` },
    {
      name: "Cost",
      value: priced ? dollars(t.costUsd) : "–",
      note: priced ? `${dollars(t.costUsd / priced)} per request at the normal price${t.unpriced ? `, without ${t.unpriced} of unknown price` : ""}` : "The price of this model isn't known",
    },
    { name: "Tokens", value: Math.round(t.tokens / t.requests).toLocaleString("en-IN"), note: "per request on average" },
  ];
  const events = [
    t.fellBack > 0 && `The backup model took over ${t.fellBack === 1 ? "once" : `${t.fellBack} times`}.`,
    t.corrected > 0 && `${t.corrected === 1 ? "One answer was" : `${t.corrected} answers were`} written again after a check.`,
    t.unsupported > 0 && `${t.unsupported === 1 ? "One answer" : `${t.unsupported} answers`} still had an amount that isn't in the data.`,
    t.stopped > 0 && `${t.stopped === 1 ? "One was" : `${t.stopped} were`} stopped by the user.`,
  ].filter(Boolean);
  return (
    <section className={card} aria-label="Overview">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-7 lg:grid-cols-4">
        {figures.map((f) => (
          <div key={f.name}>
            <dt className="text-base text-muted">{f.name}</dt>
            <dd className="wide mt-1 text-3xl font-bold text-ink sm:text-4xl">{f.value}</dd>
            <dd className="mt-1 text-base leading-snug text-body">{f.note}</dd>
          </div>
        ))}
      </dl>
      {events.length > 0 && <p className="mt-6 border-t border-line pt-5 text-body">{events.join(" ")}</p>}
    </section>
  );
}

function Days({ days }: { days: AiActivity["days"] }) {
  const most = Math.max(...days.map((d) => d.done + d.failed), 1);
  const date = (day: string, options: Intl.DateTimeFormatOptions) => new Date(day).toLocaleDateString("en-GB", { timeZone: "UTC", ...options });
  return (
    <section className={`${card} flex flex-col`}>
      <h2 className={heading}>Requests per day</h2>
      <p className="mb-5 flex gap-5 text-muted">
        <span className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-link" aria-hidden="true" /> Answered
        </span>
        <span className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-bad" aria-hidden="true" /> Failed
        </span>
      </p>
      <ol className={`flex min-h-52 flex-1 items-stretch ${days.length > 7 ? "gap-[3px]" : "gap-3"}`}>
        {days.map((d, i) => {
          const all = d.done + d.failed;
          return (
            <li key={d.day} className="flex min-w-0 flex-1 flex-col items-center gap-2" title={`${date(d.day, { day: "numeric", month: "long" })}: ${d.done} answered, ${d.failed} failed`}>
              <span className="sr-only">{`${date(d.day, { day: "numeric", month: "long" })}: ${d.done} answered, ${d.failed} failed`}</span>
              <span className="flex w-full flex-1 flex-col justify-end" aria-hidden="true">
                {days.length <= 7 && all > 0 && <span className="text-center text-sm font-semibold text-ink">{all}</span>}
                <motion.span className="flex w-full flex-col overflow-hidden rounded-t-lg" initial={{ height: 0 }} animate={{ height: `${(all / most) * 86}%` }} transition={{ ...fluid, delay: i * 0.03 }}>
                  <span className="w-full bg-bad" style={{ flexGrow: d.failed }} />
                  <span className="w-full bg-link" style={{ flexGrow: d.done }} />
                </motion.span>
                {all === 0 && <span className="h-1 w-full rounded-full bg-hover" />}
              </span>
              <span className="h-5 whitespace-nowrap text-sm text-muted" aria-hidden="true">
                {days.length <= 7 ? date(d.day, { weekday: "short" }) : i % 7 === 1 ? date(d.day, { day: "numeric", month: "short" }) : ""}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Parts({ parts }: { parts: AiActivity["parts"] }) {
  return (
    <section className={card}>
      <h2 className={heading}>What it used</h2>
      <p className="mb-4 text-muted">Models think, tools look things up in your data.</p>
      <div className="relative overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-line text-base text-muted">
              <th className="py-2 pr-4 font-medium">Name</th>
              <th className="px-2 py-2 text-right font-medium sm:px-3">Calls</th>
              <th className="px-2 py-2 text-right font-medium sm:px-3">Errors</th>
              <th className="py-2 pl-2 text-right font-medium sm:pl-3">Time</th>
            </tr>
          </thead>
          <tbody>
            {parts.map((p) => (
              <tr key={p.kind + p.name} className="border-b border-line last:border-0">
                <th scope="row" className="py-2.5 pr-2 font-medium text-ink sm:pr-4">
                  <span className="flex items-center gap-2.5">
                    <span className={`h-3 w-3 shrink-0 rounded-full ${p.kind === "model" ? "bg-link" : "bg-sun"}`} aria-hidden="true" />
                    <span className="sr-only">{p.kind}: </span>
                    {partName(p.name)}
                  </span>
                </th>
                <td className="px-2 text-right text-body sm:px-3">{p.calls}</td>
                <td className={`px-2 text-right sm:px-3 ${p.errors ? "font-semibold text-bad" : "text-muted"}`}>{p.errors || "None"}</td>
                <td className="whitespace-nowrap pl-2 text-right sm:pl-3 text-body">{seconds(p.medianMs)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const STATUS = { done: { name: "Answered", look: "text-good" }, failed: { name: "Failed", look: "text-bad" }, stopped: { name: "Stopped", look: "text-muted" } };

function Recent({ runs }: { runs: RecentRun[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <section className={card}>
      <h2 className={heading}>Latest requests</h2>
      <p className="mb-4 text-muted">Open one to see what the AI did, step by step.</p>
      <ul className="-mx-3">
        {runs.map((r) => {
          const total = Math.max(r.ms, 1);
          const isOpen = open === r.id;
          return (
            <li key={r.id} className="border-t border-line first:border-0">
              <button
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : r.id)}
                className="grid w-full grid-cols-[1fr_auto] items-center gap-x-5 gap-y-2 rounded-xl px-3 py-3.5 text-left transition-colors hover:bg-hover/60 sm:grid-cols-[11rem_1fr_6rem_6rem]"
              >
                <span className="leading-tight">
                  <span className="block font-semibold text-ink">
                    {FEATURES[r.feature]} <span className={`font-medium ${STATUS[r.status].look}`}>{STATUS[r.status].name}</span>
                  </span>
                  <span className="text-base text-muted">{new Date(r.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                </span>
                <span className="order-last col-span-2 sm:order-none sm:col-span-1">
                  <TimelineStrip spans={r.spans} total={total} />
                </span>
                <span className="text-right font-semibold text-ink">{seconds(r.ms)}</span>
                <span className="hidden text-right text-body sm:block">{r.costUsd === null ? "–" : dollars(r.costUsd)}</span>
              </button>
              {isOpen && (
                <motion.div className="px-3 pb-6 pt-2" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <RunTimeline spans={r.spans} total={total} />
                  <p className="mt-4 text-base text-muted">
                    {r.error ? `${reasonText(r.error)}. ` : ""}
                    {r.fellBack ? "The backup model took over. " : ""}
                    {r.corrections ? "The model had to write its answer again. " : ""}
                    {(r.inputTokens + r.outputTokens).toLocaleString("en-IN")} tokens in total{r.costUsd === null ? "" : `, ${dollars(r.costUsd)}`}.
                  </p>
                </motion.div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
