"use client";

import { useEffect, useState } from "react";
import { formatShort } from "@/lib/currency";
import { exampleStreams } from "./example";
import River from "./River";

const AMOUNTS = [5200, 9800, 2400];

/** The river of an example month beside the forms. Only on screens with room for it. */
export default function AuthArt() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => setStep((s) => s + 1), 3500);
    return () => clearInterval(timer);
  }, []);
  return (
    <div aria-hidden="true" className="hidden rounded-[2.5rem] bg-surface p-10 lg:block">
      <River streams={exampleStreams(AMOUNTS[step % AMOUNTS.length])} format={(n) => formatShort(n, "INR")} />
    </div>
  );
}
