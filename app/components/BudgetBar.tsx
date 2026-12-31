"use client";

import { motion } from "framer-motion";
import { fluid } from "@/lib/motion";
import RollingNumber from "./RollingNumber";

/**
 * Spending against a limit. When the limit is passed, a mark shows where it was
 * and the rest is drawn in red. The wording says the same, so color is never the only sign.
 */
export default function BudgetBar({
  label,
  spent,
  limit,
  format,
}: {
  label: string;
  spent: number;
  limit: number;
  format: (n: number) => string;
}) {
  const over = spent > limit;
  const close = !over && spent >= limit * 0.8;
  const tone = over ? "text-bad" : close ? "text-warn" : "text-good";
  const end = Math.max(spent, limit);
  const share = (n: number) => `${(n / end) * 100}%`;

  return (
    <div className={over ? "nudge" : ""}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4">
        <span className="font-semibold text-ink">{label}</span>
        <span className="text-muted">
          {format(spent)} of {format(limit)}
          <RollingNumber
            text={over ? `${format(spent - limit)} over` : `${format(limit - spent)} left`}
            className={`ml-3 align-bottom font-semibold ${tone}`}
          />
        </span>
      </div>
      <div className="relative h-4">
        <div className="flex h-full overflow-hidden rounded-full bg-track">
          <motion.div
            className={close || over ? "bg-warn-fill" : "bg-good-fill"}
            initial={{ width: 0 }}
            animate={{ width: share(Math.min(spent, limit)) }}
            transition={fluid}
          />
          {over && (
            <motion.div
              className="bg-bad-fill"
              initial={{ width: 0 }}
              animate={{ width: share(spent - limit) }}
              transition={{ ...fluid, delay: 0.25 }}
            />
          )}
        </div>
        {over && <span className="absolute -inset-y-1 w-1 -translate-x-1/2 rounded-full bg-ink" style={{ left: share(limit) }} />}
      </div>
    </div>
  );
}
