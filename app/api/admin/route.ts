import { NextResponse } from "next/server";
import { and, desc, eq, or, isNotNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { aiRuns, appErrors, expenses, feedback, users } from "@/db/schema";
import type { AdminView } from "@/lib/adminView";
import { fail, isAdmin, withUser } from "@/lib/api";
import { db } from "@/lib/db";
import { DEMO_EMAIL } from "@/lib/demoAccount";

const refused = () => fail(403, "Only an admin can see this");

/** How the app is doing: who uses it, what they say and what breaks. Never says who wrote something. */
export const GET = withUser(async (_req, user) => {
  if (!isAdmin(user)) return refused();
  const week = sql`now() - interval '7 days'`;
  const [[people], [answers], messages, errors] = await Promise.all([
    db()
      .select({
        accounts: sql<number>`count(*)::int`,
        started: sql<number>`count(*) filter (where e.weeks > 0)::int`,
        cameBack: sql<number>`count(*) filter (where e.weeks > 1)::int`,
        active: sql<number>`count(*) filter (where greatest(e.latest, r.latest) > ${week})::int`,
      })
      .from(users)
      .leftJoin(sql`(select ${expenses.userId} as user_id, count(distinct date_trunc('week', ${expenses.createdAt})) as weeks, max(${expenses.createdAt}) as latest from ${expenses} group by 1) e`, sql`e.user_id = ${users.id}`)
      .leftJoin(sql`(select ${aiRuns.userId} as user_id, max(${aiRuns.createdAt}) as latest from ${aiRuns} group by 1) r`, sql`r.user_id = ${users.id}`)
      .where(ne(users.email, DEMO_EMAIL)),
    db()
      .select({ helpful: sql<number>`count(*) filter (where ${feedback.helpful})::int`, unhelpful: sql<number>`count(*) filter (where not ${feedback.helpful})::int` })
      .from(feedback),
    db()
      .select({
        id: feedback.id, kind: feedback.kind, helpful: feedback.helpful, reason: feedback.reason, message: feedback.message, question: feedback.question,
        answer: feedback.answer, model: feedback.model, tools: feedback.tools, done: feedback.done, createdAt: feedback.createdAt,
      })
      .from(feedback)
      // A thumbs up without words is only counted above.
      .where(or(ne(feedback.message, ""), isNotNull(feedback.question), and(eq(feedback.kind, "answer"), eq(feedback.helpful, false))))
      .orderBy(feedback.done, desc(feedback.createdAt))
      .limit(100),
    db().select().from(appErrors).orderBy(desc(appErrors.lastSeen)).limit(50),
  ]);
  const view: AdminView = {
    people,
    answers,
    feedback: messages.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })),
    errors: errors.map((e) => ({ ...e, firstSeen: e.firstSeen.toISOString(), lastSeen: e.lastSeen.toISOString() })),
  };
  return NextResponse.json(view);
});

const changeSchema = z.union([z.object({ feedback: z.uuid(), done: z.boolean() }), z.object({ fixed: z.string().max(64) })]);

/** Ticks off feedback, or forgets an error that was fixed. If it happens again, it comes back. */
export const PATCH = withUser(async (req, user) => {
  if (!isAdmin(user)) return refused();
  const body = changeSchema.safeParse(await req.json());
  if (!body.success) return fail(400, "This can't be changed");
  if ("fixed" in body.data) await db().delete(appErrors).where(eq(appErrors.key, body.data.fixed));
  else await db().update(feedback).set({ done: body.data.done }).where(eq(feedback.id, body.data.feedback));
  return NextResponse.json({ ok: true });
});
