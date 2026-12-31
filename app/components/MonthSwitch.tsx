"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { monthLabel, shiftMonth } from "@/lib/dates";
import { snappy } from "@/lib/motion";
import Icon from "./Icon";

const round =
  "grid h-11 w-11 shrink-0 place-items-center rounded-full bg-surface text-ink transition-[background-color,transform] duration-200 hover:bg-hover active:scale-90";

export default function MonthSwitch({ month, onChange }: { month: string; onChange: (month: string) => void }) {
  const [direction, setDirection] = useState(1);
  const go = (by: 1 | -1) => {
    setDirection(by);
    onChange(shiftMonth(month, by));
  };
  return (
    <div className="flex items-center gap-2">
      <button onClick={() => go(-1)} aria-label="Previous month" className={round}>
        <Icon name="left" />
      </button>
      <h2 aria-live="polite" className="relative h-8 w-44 overflow-hidden text-center text-lg font-semibold leading-8 text-ink">
        <AnimatePresence initial={false} custom={direction}>
          <motion.span
            key={month}
            className="absolute inset-0"
            custom={direction}
            variants={{ from: (d: number) => ({ x: d * 90, opacity: 0 }), in: { x: 0, opacity: 1 }, to: (d: number) => ({ x: d * -90, opacity: 0 }) }}
            initial="from"
            animate="in"
            exit="to"
            transition={snappy}
          >
            {monthLabel(month)}
          </motion.span>
        </AnimatePresence>
      </h2>
      <button onClick={() => go(1)} aria-label="Next month" className={round}>
        <Icon name="right" />
      </button>
    </div>
  );
}
