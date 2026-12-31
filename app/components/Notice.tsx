"use client";

import { motion } from "framer-motion";
import { snappy } from "@/lib/motion";

const TONES = {
  error: "bg-bad-soft text-bad",
  success: "bg-good-soft text-good",
  info: "bg-surface text-body",
};

export default function Notice({
  tone = "error",
  children,
}: {
  tone?: keyof typeof TONES;
  children: React.ReactNode;
}) {
  return (
    <motion.div
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-2xl px-5 py-3.5 font-medium ${TONES[tone]}`}
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={snappy}
    >
      {children}
    </motion.div>
  );
}
