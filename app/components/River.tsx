"use client";

import { useId, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { fluid } from "@/lib/motion";
import { useWidth } from "../hooks/useWidth";
import RollingNumber from "./RollingNumber";

export type Stream = {
  name: string;
  amount: number;
  color: string;
  /** Written under the amount, for example "₹200 over budget". */
  note?: string;
};

const GAP = 8;

function shape(streams: Stream[], width: number) {
  const small = width < 560;
  const labels = small ? 138 : 190;
  const trunk = small ? 190 : 250;
  const total = streams.reduce((sum, s) => sum + s.amount, 0) || 1;
  const end = Math.max(40, width - labels - 14);
  const bend = end * 0.52;

  // Every stream keeps its true thickness. Thin ones only get more room around them for the label.
  const rows = streams.map((s) => {
    const thickness = (s.amount / total) * trunk;
    return { ...s, thickness, room: Math.max((small ? 44 : 50) + (s.note ? 20 : 0), thickness) + GAP };
  });
  const height = rows.reduce((sum, r) => sum + r.room, 0);

  let from = Math.max(0, (height - trunk) / 2);
  let to = 0;
  const drawn = rows.map((r) => {
    const [a, b] = [from, from + r.thickness];
    const middle = to + r.room / 2;
    const [c, d] = [middle - r.thickness / 2, middle + r.thickness / 2];
    from = b;
    to += r.room;
    const n = (v: number) => v.toFixed(1);
    return {
      ...r,
      middle,
      band: `M0,${n(a)} C${n(bend)},${n(a)} ${n(bend)},${n(c)} ${n(end)},${n(c)} L${n(end)},${n(d)} C${n(bend)},${n(d)} ${n(bend)},${n(b)} 0,${n(b)} Z`,
      center: `M0,${n((a + b) / 2)} C${n(bend)},${n((a + b) / 2)} ${n(bend)},${n(middle)} ${n(end)},${n(middle)}`,
    };
  });
  return { drawn, height: Math.max(height, trunk), end, labels };
}

/** Money that comes in on the left and splits into one stream per purpose. Thickness is amount. */
export default function River({ streams, format }: { streams: Stream[]; format: (n: number) => string }) {
  const [ref, width] = useWidth();
  const [active, setActive] = useState<string | null>(null);
  const clip = useId();
  const { drawn, height, end, labels } = shape(streams, width);
  const faded = (name: string) => active !== null && active !== name;

  return (
    <div ref={ref} className="relative w-full" style={{ minHeight: 260, height: width ? height : undefined }}>
      {width > 0 && (
        <>
          <svg width={end} height={height} className="absolute left-0 top-0 overflow-visible" aria-hidden="true">
            <clipPath id={clip}>
              <motion.rect
                y={-20}
                height={height + 40}
                initial={{ width: 0 }}
                animate={{ width: end + 2 }}
                transition={{ duration: 1.3, ease: [0.3, 0.1, 0.2, 1] }}
              />
            </clipPath>
            <g clipPath={`url(#${clip})`}>
              <AnimatePresence initial={false}>
                {drawn.map((s, i) => (
                  <motion.g
                    key={s.name}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: faded(s.name) ? 0.18 : 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.25 }}
                    onPointerEnter={() => setActive(s.name)}
                    onPointerLeave={() => setActive(null)}
                  >
                    <motion.path fill={s.color} initial={{ d: s.band }} animate={{ d: s.band }} transition={fluid} />
                    {s.thickness > 5 && (
                      <motion.path
                        initial={{ d: s.center }}
                        animate={{ d: s.center }}
                        transition={fluid}
                        className="flow"
                        style={{ "--flow-time": `${1.6 + (i % 3) * 0.5}s` } as React.CSSProperties}
                        fill="none"
                        stroke="var(--surface)"
                        strokeOpacity="0.75"
                        strokeWidth={Math.min(6, Math.max(2.5, s.thickness / 6))}
                        strokeLinecap="round"
                      />
                    )}
                  </motion.g>
                ))}
              </AnimatePresence>
            </g>
          </svg>

          <ul className="absolute right-0 top-0" style={{ width: labels }}>
            <AnimatePresence initial={false}>
              {drawn.map((s) => (
                <motion.li
                  key={s.name}
                  className="absolute left-0 top-0 w-full"
                  initial={{ opacity: 0, y: s.middle }}
                  animate={{ opacity: faded(s.name) ? 0.35 : 1, y: s.middle }}
                  exit={{ opacity: 0 }}
                  transition={fluid}
                  onPointerEnter={() => setActive(s.name)}
                  onPointerLeave={() => setActive(null)}
                >
                  <div className="-translate-y-1/2 leading-tight">
                    <span className="block truncate text-sm text-muted sm:text-base">{s.name}</span>
                    <RollingNumber text={format(s.amount)} className="text-base font-semibold text-ink sm:text-lg" />
                    {s.note && <span className="block text-sm font-medium text-bad">{s.note}</span>}
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </>
      )}
    </div>
  );
}
