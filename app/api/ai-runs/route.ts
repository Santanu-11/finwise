import { NextResponse } from "next/server";
import { and, desc, eq, getTableColumns, gte, sql } from "drizzle-orm";
import { z } from "zod";
import { aiRuns } from "@/db/schema";
import type { AiActivity } from "@/lib/aiActivity";
import { fail, isAdmin, withUser } from "@/lib/api";
import { addDays } from "@/lib/dates";
import { db } from "@/lib/db";

const querySchema = z.object({
  days: z.enum(["7", "30"]).default("7").transform(Number),
  /** Minutes to add to UTC to get the user's own time, so a day is their day. */
  offset: z.coerce.number().int().min(-840).max(840).default(0),
  everyone: z.string().optional().transform((v) => v === "1"),
});

/** How the AI did lately: for this user, or for everyone together when an admin asks. Never says whose request it was. */
export const GET = withUser(async (req, user) => {
  const query = querySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!query.success) return fail(400, "Choose 7 or 30 days");
  const { days, offset, everyone } = query.data;
  const admin = isAdmin(user);
  if (everyone && !admin) return fail(403, "Only an admin can see this");

  const today = new Date(Date.now() + offset * 60_000).toISOString().slice(0, 10);
  const first = addDays(today, 1 - days);
  const since = new Date(Date.parse(first) - offset * 60_000);
  const wanted = and(gte(aiRuns.createdAt, since), everyone ? undefined : eq(aiRuns.userId, user.id));

  const count = (condition?: ReturnType<typeof sql>) => (condition ? sql<number>`count(*) filter (where ${condition})::int` : sql<number>`count(*)::int`);
  const done = sql`${aiRuns.status} = 'done'`;
  const failed = sql`${aiRuns.status} = 'failed'`;
  const percentile = (p: number) => sql<number | null>`percentile_cont(${sql.raw(String(p))}) within group (order by ${aiRuns.ms}) filter (where ${done})::float`;
  const day = sql<string>`to_char((${aiRuns.createdAt} at time zone 'UTC') + make_interval(mins => ${offset}::int), 'YYYY-MM-DD')`.as("day");

  const [[total], perDay, parts, recent] = await Promise.all([
    db()
      .select({
        requests: count(),
        done: count(done),
        failed: count(failed),
        stopped: count(sql`${aiRuns.status} = 'stopped'`),
        fellBack: count(sql`${aiRuns.fellBack}`),
        corrected: count(sql`${aiRuns.corrections} > 0`),
        unsupported: count(sql`${aiRuns.unsupported} > 0`),
        medianMs: percentile(0.5),
        slowMs: percentile(0.95),
        costUsd: sql<number>`coalesce(sum(${aiRuns.costUsd}), 0)::float`,
        unpriced: count(sql`${aiRuns.costUsd} is null`),
        tokens: sql<number>`coalesce(sum(${aiRuns.inputTokens} + ${aiRuns.outputTokens}), 0)::float`,
      })
      .from(aiRuns)
      .where(wanted),
    db().select({ day, done: count(done), failed: count(failed) }).from(aiRuns).where(wanted).groupBy(sql`day`),
    db()
      .select({
        kind: sql<"model" | "tool">`span->>'kind'`,
        name: sql<string>`span->>'name'`,
        calls: count(),
        errors: sql<number>`count(span->>'error')::int`,
        medianMs: sql<number>`percentile_cont(0.5) within group (order by (span->>'ms')::float)`,
      })
      .from(sql`${aiRuns}, jsonb_array_elements(${aiRuns.spans}) as span`)
      .where(wanted)
      .groupBy(sql`1, 2`)
      .orderBy(sql`3 desc, 2`),
    db().select({ ...getTableColumns(aiRuns), userId: sql<null>`null` }).from(aiRuns).where(wanted).orderBy(desc(aiRuns.createdAt)).limit(25),
  ]);

  const found = new Map(perDay.map((d) => [d.day, d]));
  const activity: AiActivity = {
    admin,
    total,
    days: Array.from({ length: days }, (_, i) => {
      const day = addDays(first, i);
      return { day, done: found.get(day)?.done ?? 0, failed: found.get(day)?.failed ?? 0 };
    }),
    parts,
    recent: recent.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
  };
  return NextResponse.json(activity);
});
