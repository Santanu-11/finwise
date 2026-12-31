import type { aiRuns } from "@/db/schema";

export type RecentRun = Omit<typeof aiRuns.$inferSelect, "userId" | "createdAt"> & { createdAt: string };
export type AiActivity = {
  /** Whether this user may also see everyone's requests together. */
  admin: boolean;
  total: {
    requests: number;
    done: number;
    failed: number;
    stopped: number;
    fellBack: number;
    corrected: number;
    unsupported: number;
    /** Half of the answers were faster than this. */
    medianMs: number | null;
    /** Only one in twenty was slower than this. */
    slowMs: number | null;
    costUsd: number;
    /** Requests to a model whose price isn't known, so the cost leaves them out. */
    unpriced: number;
    tokens: number;
  };
  days: { day: string; done: number; failed: number }[];
  parts: { kind: "model" | "tool"; name: string; calls: number; errors: number; medianMs: number }[];
  recent: RecentRun[];
};
