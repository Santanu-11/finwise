"use client";

import { useId } from "react";
import { motion } from "framer-motion";
import { snappy } from "@/lib/motion";

/** A few options next to each other, of which one is chosen. */
export default function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; name: string }[]; value: T; onChange: (value: T) => void }) {
  const id = useId();
  return (
    <div role="group" aria-label={label} className="flex rounded-full bg-hover p-1">
      {options.map((o) => (
        <button key={o.value} aria-pressed={o.value === value} onClick={() => onChange(o.value)} className={`relative rounded-full px-4 py-2 text-base font-semibold transition-colors ${o.value === value ? "text-ink" : "text-muted hover:text-ink"}`}>
          {o.value === value && <motion.span layoutId={id} transition={snappy} className="absolute inset-0 rounded-full bg-surface" />}
          <span className="relative">{o.name}</span>
        </button>
      ))}
    </div>
  );
}
