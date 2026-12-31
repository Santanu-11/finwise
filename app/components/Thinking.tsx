"use client";

import { motion } from "framer-motion";
import { card } from "./styles";

const STREAMS = [
  { d: "M0 20C130 20 150 80 300 80", color: "#e0218a" },
  { d: "M0 60C130 60 150 80 300 80", color: "#ffc233" },
  { d: "M0 100C130 100 150 80 300 80", color: "#00a3bf" },
  { d: "M0 140C130 140 150 80 300 80", color: "#8a79dc" },
];

/** Streams that run together while the AI is working. */
export default function Thinking({ text }: { text: string }) {
  return (
    <div role="status" className={`${card} flex flex-col items-center gap-6 py-12!`}>
      <svg viewBox="0 0 360 160" className="w-full max-w-md" fill="none" strokeLinecap="round" aria-hidden="true">
        {STREAMS.map((s, i) => (
          <g key={s.d}>
            <motion.path
              d={s.d}
              stroke={s.color}
              strokeWidth="14"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.8, delay: i * 0.12 }}
            />
            <path d={s.d} stroke="#fff" strokeOpacity="0.8" strokeWidth="5" className="flow" style={{ "--flow-time": `${0.8 + i * 0.15}s` } as React.CSSProperties} />
          </g>
        ))}
        <motion.circle cx="316" cy="80" fill="var(--ink)" initial={{ r: 24 }} animate={{ r: [24, 31, 24] }} transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }} />
      </svg>
      <p className="text-center text-lg text-body">{text}</p>
    </div>
  );
}
