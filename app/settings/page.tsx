"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import AccountData from "../components/AccountData";
import Notice from "../components/Notice";
import Page, { Loading } from "../components/Page";
import { card, heading, input, label, primary, secondary, textLink } from "../components/styles";
import { useSignedIn } from "../hooks/useAccount";
import { useThemeChoice } from "../hooks/useTheme";
import { messageOf, request } from "@/lib/client";
import { CURRENCIES, CURRENCY_CODES, type Currency } from "@/lib/currency";
import { todayLocal } from "@/lib/dates";
import { snappy } from "@/lib/motion";
import { setThemeChoice, type ThemeChoice } from "@/lib/theme";
import type { Settings } from "@/lib/types";

type SectionProps = { settings: Settings; onChange: (settings: Settings) => void };

export default function SettingsPage() {
  const { settings, setSettings, error } = useSignedIn();
  return (
    <Page title="Settings" intro="Choose how FinWise looks, counts and writes to you." narrow>
      {error && <Notice>{error}</Notice>}
      {!settings && !error && <Loading text="Loading your settings…" />}
      {settings && (
        <>
          {settings.isDemo && (
            <Notice tone="info">The demo account is shared, so only the appearance can be changed. Sign up to use everything.</Notice>
          )}
          <Appearance />
          <HomeCurrency settings={settings} onChange={setSettings} />
          <WeeklyDigest settings={settings} onChange={setSettings} />
          {!settings.isDemo && <AccountSection settings={settings} />}
          <AccountData settings={settings} />
          <p className="px-2 text-body">
            Something missing or broken?{" "}
            <Link href="/feedback" className={textLink}>
              Send feedback
            </Link>
            {settings.isAdmin && (
              <>
                {" "}or open the{" "}
                <Link href="/admin" className={textLink}>
                  admin page
                </Link>
              </>
            )}
            .
          </p>
        </>
      )}
    </Page>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={`${card} space-y-4`}>
      <h2 className={heading}>{title}</h2>
      {children}
    </section>
  );
}

type Message = { tone: "error" | "success"; text: string } | null;

/** Keeps track of one running action and what came out of it. */
function useAction() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  async function run(task: () => Promise<string>) {
    setBusy(true);
    setMessage(null);
    try {
      const text = await task();
      if (text) setMessage({ tone: "success", text });
    } catch (err) {
      setMessage({ tone: "error", text: messageOf(err) });
    } finally {
      setBusy(false);
    }
  }
  return { busy, run, note: message && <Notice tone={message.tone}>{message.text}</Notice> };
}

function Appearance() {
  const choice = useThemeChoice();
  const options: [ThemeChoice, string][] = [
    ["system", "Like my device"],
    ["light", "Light"],
    ["dark", "Dark"],
  ];
  return (
    <Section title="Appearance">
      <fieldset className="flex max-w-lg rounded-full bg-canvas p-1.5">
        <legend className="sr-only">Theme</legend>
        {options.map(([value, name]) => (
          <label
            key={value}
            className={`relative flex-1 cursor-pointer rounded-full px-2 py-2 text-center font-medium leading-tight transition-colors has-focus-visible:ring-4 has-focus-visible:ring-link/40 ${choice === value ? "text-canvas" : "text-body hover:text-ink"}`}
          >
            {choice === value && <motion.span layoutId="theme-pill" className="absolute inset-0 rounded-full bg-ink" transition={snappy} />}
            <input type="radio" name="theme" className="sr-only" checked={choice === value} onChange={() => setThemeChoice(value)} />
            <span className="relative">{name}</span>
          </label>
        ))}
      </fieldset>
    </Section>
  );
}

function HomeCurrency({ settings, onChange }: SectionProps) {
  const { busy, run, note } = useAction();
  const [next, setNext] = useState<Currency>(settings.currency);
  const [rate, setRate] = useState("");
  const changed = next !== settings.currency;

  function choose(currency: Currency) {
    setNext(currency);
    setRate("");
    run(async () => {
      if (currency === settings.currency) return "";
      const found = await request<{ rate: number }>(`/api/rates?from=${settings.currency}&to=${currency}&date=${todayLocal()}`);
      setRate(String(found.rate));
      return "";
    });
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    run(async () => {
      await request("/api/settings/currency", "PUT", { currency: next, rate: Number(rate) });
      onChange({ ...settings, currency: next });
      setRate("");
      return `Your home currency is now ${next}.`;
    });
  }

  return (
    <Section title="Home currency">
      <form onSubmit={save} className="space-y-4">
        <div className="max-w-xs">
          <label htmlFor="home-currency" className={label}>
            Show all amounts in
          </label>
          <select
            id="home-currency"
            className={input}
            value={next}
            disabled={busy || settings.isDemo}
            onChange={(e) => choose(e.target.value as Currency)}
          >
            {CURRENCY_CODES.map((c) => (
              <option key={c} value={c}>
                {c} – {CURRENCIES[c]}
              </option>
            ))}
          </select>
        </div>
        {changed && (
          <>
            <div className="flex flex-wrap items-center gap-2 text-body">
              <label htmlFor="home-rate">1 {settings.currency} =</label>
              <input
                id="home-rate"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                required
                className={`${input} w-36!`}
                value={rate}
                onChange={(e) => setRate(e.target.value)}
              />
              <span>{next}</span>
            </div>
            <p className="text-muted">
              Everything you&apos;ve saved so far will be shown in {next} at this rate. The original amounts are kept, so
              switching back to {settings.currency} brings them back unchanged.
            </p>
            <button type="submit" disabled={busy} className={primary}>
              Change to {next}
            </button>
          </>
        )}
      </form>
      {note}
    </Section>
  );
}

function WeeklyDigest({ settings, onChange }: SectionProps) {
  const { busy, run, note } = useAction();
  const blocked = settings.isDemo || !settings.emailAvailable || !settings.emailVerified;

  const toggle = (weeklyDigest: boolean) =>
    run(async () => {
      const result = await request<{ settings: Settings }>("/api/settings", "PATCH", { weeklyDigest });
      onChange(result.settings);
      return weeklyDigest ? "You'll get your digest every Monday." : "The weekly digest is off.";
    });

  return (
    <Section title="Weekly digest">
      <label className="flex items-start gap-4 text-body">
        <input
          type="checkbox"
          className="switch mt-0.5"
          checked={settings.weeklyDigest}
          disabled={busy || (blocked && !settings.weeklyDigest)}
          onChange={(e) => toggle(e.target.checked)}
        />
        <span className="min-w-0">
          Email me a summary of my spending every Monday, sent to <strong className="text-ink">{settings.email}</strong>.
          Weeks without expenses are skipped.
        </span>
      </label>
      {!settings.isDemo && !settings.emailAvailable && <Notice tone="info">Email isn&apos;t set up on this server yet.</Notice>}
      {!settings.isDemo && settings.emailAvailable && !settings.emailVerified && (
        <Notice tone="info">Confirm your email below to turn this on.</Notice>
      )}
      {!blocked && (
        <button
          disabled={busy}
          className={secondary}
          onClick={() =>
            run(async () => {
              await request("/api/settings/digest", "POST");
              return `We've sent last week's digest to ${settings.email}.`;
            })
          }
        >
          Send me one now
        </button>
      )}
      {note}
    </Section>
  );
}

function AccountSection({ settings }: { settings: Settings }) {
  const { busy, run, note } = useAction();
  const send = (route: string, text: string) =>
    run(async () => {
      await request(`/api/auth/${route}`, "POST", { email: settings.email });
      return text;
    });

  return (
    <Section title="Account">
      <p className="text-body">
        {settings.email} ·{" "}
        {settings.emailVerified ? (
          <span className="font-semibold text-good">Confirmed</span>
        ) : (
          <span className="font-semibold text-warn">Not confirmed</span>
        )}
      </p>
      {settings.emailAvailable && (
        <div className="flex flex-wrap gap-3">
          {!settings.emailVerified && (
            <button
              disabled={busy}
              className={primary}
              onClick={() => send("resend-verification", `We've sent a confirmation link to ${settings.email}.`)}
            >
              Confirm my email
            </button>
          )}
          <button
            disabled={busy}
            className={secondary}
            onClick={() => send("forgot-password", `We've sent a password link to ${settings.email}. It lasts 1 hour.`)}
          >
            {settings.hasPassword ? "Change password" : "Set a password"}
          </button>
        </div>
      )}
      {note}
    </Section>
  );
}
