"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { motion, useScroll, useTransform, type MotionValue } from "framer-motion";
import BudgetBar from "./components/BudgetBar";
import { EXAMPLE_INCOME, exampleStreams } from "./components/example";
import Gullak from "./components/Gullak";
import River from "./components/River";
import RollingNumber from "./components/RollingNumber";
import { accent, primary, secondary } from "./components/styles";
import { formatShort } from "@/lib/currency";
import { fluid } from "@/lib/motion";

const rupees = (n: number) => formatShort(n, "INR");
const headline = "wide text-3xl font-bold leading-[1.08] text-ink sm:text-4xl";

export default function LandingPage() {
  const { status } = useSession();
  const router = useRouter();

  // If already logged in → go straight to dashboard
  useEffect(() => {
    if (status === "authenticated") router.push("/dashboard");
  }, [status, router]);

  return (
    <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
      <Hero />
      <div className="grid gap-6 lg:grid-cols-12">
        <ImportDemo />
        <GullakDemo />
        <BudgetDemo />
      </div>
      <Advice />
      <section className="flex flex-col items-start gap-6 rounded-[2.5rem] bg-ink px-7 py-12 text-canvas sm:px-12 sm:py-16 md:flex-row md:items-center md:justify-between">
        <h2 className="wide max-w-lg text-3xl font-bold leading-[1.08] sm:text-5xl">Start with this month&apos;s expenses</h2>
        <Link href="/signup" className={`${accent} px-8! py-4! text-lg!`}>
          Create a free account
        </Link>
      </section>
    </main>
  );
}

/** The river itself, with one habit that visitors can change. */
function Hero() {
  const [eatingOut, setEatingOut] = useState(5200);
  const kept = exampleStreams(eatingOut).at(-1)!.amount;

  return (
    <section className="pb-20 pt-10 sm:pt-16">
      <h1 className="text-[clamp(2.6rem,10.500vw,7.500rem)] font-bold leading-[0.95] text-ink">
        <span className="wide widen block whitespace-nowrap">See where</span>
        <span className="wide widen block whitespace-nowrap" style={{ animationDelay: "0.12s" }}>
          money goes
        </span>
      </h1>
      <div className="mt-7 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <p className="max-w-xl text-xl leading-snug text-body">
          FinWise turns your month into a river. Every habit is a stream, and what&apos;s left at the end is yours to keep.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/signup" className={`${primary} px-7! py-3.5! text-lg!`}>
            Get started
          </Link>
          <Link href="/signin" className={`${secondary} px-7! py-3! text-lg!`}>
            Sign in
          </Link>
        </div>
      </div>

      <div className="mt-12 rounded-[2.5rem] bg-surface p-6 sm:p-10">
        <div className="mb-10 grid items-end gap-6 md:grid-cols-2">
          <div>
            <label htmlFor="eating-out" className="flex items-baseline justify-between text-lg text-body">
              <span>
                Try it: what if you spent this on <strong className="text-ink">eating out</strong>?
              </span>
            </label>
            <input
              id="eating-out"
              type="range"
              min="0"
              max="15000"
              step="100"
              value={eatingOut}
              onChange={(e) => setEatingOut(Number(e.target.value))}
              aria-valuetext={rupees(eatingOut)}
              className="slider mt-4 w-full"
              style={{ "--at": `${(eatingOut / 15000) * 100}%` } as React.CSSProperties}
            />
          </div>
          <p className="text-lg text-body md:text-right">
            You keep <RollingNumber text={rupees(kept * 12)} className="wide align-bottom text-3xl font-bold text-ink" /> in a year
          </p>
        </div>
        <River streams={exampleStreams(eatingOut)} format={rupees} />
        <p className="mt-8 text-muted">An example month with {rupees(EXAMPLE_INCOME)} of income.</p>
      </div>
    </section>
  );
}

const CSV_ROWS = [
  { raw: '15/12/2026,"15,000",rent', clean: ["15 Dec", "Rent", "₹15,000"] },
  { raw: "16/12/2026,$18.40,travel,USD", clean: ["16 Dec", "Travel", "$18.40"] },
  { raw: "31/02/2026,900,bills", problem: "31 February doesn't exist" },
  { raw: "17/12/2026,₹ 250,food", clean: ["17 Dec", "Food", "₹250"] },
];

/** Raw lines of a bank file that turn into expenses, one after the other. */
function ImportDemo() {
  return (
    <section className="rounded-[2.5rem] bg-surface p-7 sm:p-10 lg:col-span-7">
      <h2 className={headline}>Drop in a file from your bank</h2>
      <p className="mt-3 max-w-lg text-lg text-body">
        Indian dates, commas and foreign currencies are understood. Rows that make no sense are left out, and you see why.
      </p>
      <motion.ul className="mt-8 space-y-2.5" initial="raw" whileInView="read" viewport={{ once: true, amount: 0.6 }} transition={{ staggerChildren: 0.45, delayChildren: 0.4 }}>
        {CSV_ROWS.map((row) => (
          <motion.li key={row.raw} className="relative h-14 overflow-hidden rounded-2xl bg-canvas">
            <motion.span
              aria-hidden="true"
              className="absolute inset-0 flex items-center truncate px-5 text-muted"
              variants={{ raw: { y: "0%" }, read: { y: "-100%" } }}
              transition={fluid}
            >
              {row.raw}
            </motion.span>
            <motion.span
              className={`absolute inset-0 flex items-center gap-4 px-5 ${row.problem ? "bg-bad-soft font-medium text-bad" : "text-ink"}`}
              variants={{ raw: { y: "100%" }, read: { y: "0%" } }}
              transition={fluid}
            >
              {row.clean ? (
                <>
                  <span className="w-14 text-muted">{row.clean[0]}</span>
                  <span className="mr-auto font-medium">{row.clean[1]}</span>
                  <span className="font-semibold">{row.clean[2]}</span>
                </>
              ) : (
                <span className="truncate">Left out: {row.problem}</span>
              )}
            </motion.span>
          </motion.li>
        ))}
      </motion.ul>
    </section>
  );
}

const TARGET = 80000;

function GullakDemo() {
  const [saved, setSaved] = useState(32000);
  const [drops, setDrops] = useState(0);
  const full = saved >= TARGET;
  return (
    <section className="flex flex-col rounded-[2.5rem] bg-[#00606f] p-7 text-white sm:p-10 lg:col-span-5 lg:row-span-2">
      <h2 className="wide text-3xl font-bold leading-[1.08] sm:text-4xl">Fill a gullak for what you want</h2>
      <p className="mt-3 text-lg text-white/85">Name it, set a date, and see how much to put aside each month.</p>
      <div className="my-auto flex flex-col items-center py-8" style={{ "--ink": "#ffffff", "--hover": "#0b7485" } as React.CSSProperties}>
        <Gullak percent={(saved / TARGET) * 100} drops={drops} className="h-64 sm:h-80" />
        <p className="mt-5 text-xl">
          New laptop: <RollingNumber text={rupees(saved)} className="align-bottom font-bold" /> of {rupees(TARGET)}
        </p>
      </div>
      <button
        className={accent}
        onClick={() => {
          setSaved(full ? 32000 : saved + 8000);
          setDrops(full ? 0 : drops + 1);
        }}
      >
        {full ? "Start again" : "Put in ₹8,000"}
      </button>
    </section>
  );
}

function BudgetDemo() {
  const [spent, setSpent] = useState(2100);
  const over = spent > 3000;
  return (
    <section className="rounded-[2.5rem] bg-surface p-7 sm:p-10 lg:col-span-7">
      <h2 className={headline}>Know before you order</h2>
      <p className="mb-8 mt-3 max-w-lg text-lg text-body">Give a category a limit. The bar shows how close you are, and exactly how far you went past it.</p>
      <BudgetBar label="Shopping" spent={spent} limit={3000} format={rupees} />
      <button className={`${secondary} mt-7`} onClick={() => setSpent(over ? 2100 : spent + 700)}>
        {over ? "Start again" : "Order something for ₹700"}
      </button>
    </section>
  );
}

const ADVICE =
  "You went ₹253 over on shopping, but you still have ₹22,785 left this month. Your laptop needs ₹4,667 a month to be ready by June, so you can set that aside today.";

/** Example advice whose words light up while the page scrolls by. */
function Advice() {
  const ref = useRef<HTMLQuoteElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.5"] });
  const words = ADVICE.split(" ");
  return (
    <section className="py-24 sm:py-32">
      <blockquote ref={ref} className="wide max-w-5xl text-3xl font-semibold leading-[1.25] text-ink sm:text-5xl sm:leading-[1.2]">
        {words.map((word, i) => (
          <Word key={i} progress={scrollYProgress} at={i / words.length}>
            {word}
          </Word>
        ))}
      </blockquote>
      <p className="mt-8 max-w-xl text-lg text-muted">
        That&apos;s the kind of advice Google&apos;s Gemini AI writes from your own totals, budgets and goals. For this, your notes and your name are never sent.
      </p>
    </section>
  );
}

function Word({ progress, at, children }: { progress: MotionValue<number>; at: number; children: string }) {
  const opacity = useTransform(progress, [at, Math.min(1, at + 0.08)], [0.22, 1]);
  return <motion.span style={{ opacity }}>{children} </motion.span>;
}
