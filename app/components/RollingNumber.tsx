"use client";

import { motion } from "framer-motion";
import { fluid } from "@/lib/motion";

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/**
 * An amount whose digits roll to their new value, like on a cash counter.
 * With `fit`, the text shrinks when a long amount would be wider than that
 * share of the screen (in percent). `max` is its largest size in rem.
 */
export default function RollingNumber({
  text,
  className = "",
  fit,
  max = 2,
}: {
  text: string;
  className?: string;
  fit?: number;
  max?: number;
}) {
  const chars = [...text];
  return (
    <span
      className={`inline-block whitespace-nowrap ${className}`}
      // A character of this typeface is at most about 0.72 of its size wide.
      style={fit ? { fontSize: `min(${max}rem, ${(fit / text.length / 0.72).toFixed(2)}vw)` } : undefined}
    >
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="inline-flex leading-[1.15]">
        {chars.map((char, i) => {
          // Counted from the right, so the ones stay the ones when an amount gets longer.
          const key = chars.length - i;
          if (!/\d/.test(char)) return <span key={`${key}${char}`}>{char === " " ? "\u00a0" : char}</span>;
          return (
            <span key={key} className="inline-block h-[1.15em] overflow-hidden text-center">
              <motion.span
                className="block"
                initial={{ y: "0%" }}
                animate={{ y: `-${Number(char) * 10}%` }}
                transition={fluid}
              >
                {DIGITS.map((d) => (
                  <span key={d} className="block h-[1.15em]">
                    {d}
                  </span>
                ))}
              </motion.span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
