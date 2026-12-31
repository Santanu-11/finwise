"use client";

import { motion } from "framer-motion";

const COLORS = ["#e0218a", "#ffc233", "#00a3bf", "#f0682b", "#86b01f", "#8a79dc"];
const PIECES = Array.from({ length: 28 }, (_, i) => {
  const angle = (i / 28) * Math.PI * 2;
  const reach = 90 + ((i * 37) % 70);
  return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach - 30, turn: (i * 83) % 360, color: COLORS[i % COLORS.length] };
});

/** Paper confetti for a goal that has just been reached. Plays once when it appears. */
export default function Burst() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 z-10">
      {PIECES.map((p, i) => (
        <motion.span
          key={i}
          className="absolute h-3 w-2 rounded-[2px]"
          style={{ backgroundColor: p.color }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 0.4 }}
          animate={{ x: p.x, y: [0, p.y, p.y + 90], opacity: [1, 1, 0], rotate: p.turn * 3, scale: 1 }}
          transition={{ duration: 1.5, ease: "easeOut", times: [0, 0.45, 1] }}
        />
      ))}
    </span>
  );
}
