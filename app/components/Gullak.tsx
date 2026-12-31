"use client";

import { useId } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { fluid } from "@/lib/motion";

const POT = "M60 12c6 0 10 4 10 10 28 6 43 31 42 57-1 28-22 45-52 45S9 107 8 79C7 53 22 28 50 22c0-6 4-10 10-10z";
const WAVE = "M-60 0q15-7 30 0t30 0 30 0 30 0 30 0 30 0 30 0 30 0V140H-60z";

/**
 * A clay money pot that fills up to `percent`. Raise `drops` to let a coin fall in.
 */
export default function Gullak({ percent, drops = 0, className = "" }: { percent: number; drops?: number; className?: string }) {
  const clip = useId();
  // The pot is 112 high. A little is always left at the top until the goal is reached.
  const level = 124 - Math.min(100, percent) * 1.12;

  return (
    <svg viewBox="0 -34 120 162" className={className} aria-hidden="true">
      <clipPath id={clip}>
        <path d={POT} />
      </clipPath>
      <AnimatePresence>
        {drops > 0 && (
          <motion.g
            key={drops}
            initial={{ y: -30, opacity: 1 }}
            animate={{ y: 62, opacity: [1, 1, 0] }}
            transition={{ duration: 0.7, ease: "easeIn", times: [0, 0.85, 1] }}
          >
            <circle cx="60" cy="-8" r="10" fill="#ffc233" stroke="#b57900" strokeWidth="2" />
            <path d="M56-12h8M56-8h8M57-4l5 0" stroke="#b57900" strokeWidth="2" strokeLinecap="round" />
          </motion.g>
        )}
      </AnimatePresence>
      <path d={POT} fill="var(--hover)" />
      <g clipPath={`url(#${clip})`}>
        <motion.g initial={{ y: 130 }} animate={{ y: level }} transition={fluid}>
          <path d={WAVE} className="wave" fill="#ffc233" opacity="0.45" transform="translate(0 -4)" style={{ animationDuration: "6s" }} />
          <path d={WAVE} className="wave" fill="#ffc233" />
        </motion.g>
      </g>
      <path d={POT} fill="none" stroke="var(--ink)" strokeWidth="3" />
      <path d="M46 38h28" stroke="var(--ink)" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}
