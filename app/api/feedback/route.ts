import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { feedback } from "@/db/schema";
import { fail, withUser } from "@/lib/api";
import { db } from "@/lib/db";
import { clientIp, takeAttempt } from "@/lib/rateLimit";
import { feedbackSchema, firstIssue } from "@/lib/validation";

/** Feedback on an answer or on the app. Sending the same id again changes the earlier one. */
export const POST = withUser(async (req, user) => {
  const parsed = feedbackSchema.safeParse(await req.json());
  if (!parsed.success) return fail(400, firstIssue(parsed.error));
  const who = user.isDemo ? `demo:${clientIp(req.headers.get("x-forwarded-for"))}` : user.id;
  if (!(await takeAttempt("feedback", who))) return fail(429, "That's a lot of feedback for one day. Please send the rest tomorrow.");

  const { id, ...given } = parsed.data;
  const values =
    given.kind === "answer"
      ? {
          kind: given.kind,
          helpful: given.helpful,
          reason: given.helpful ? null : (given.reason ?? null),
          message: given.message,
          model: given.model ?? null,
          tools: given.tools ?? null,
          question: given.shared?.question ?? null,
          answer: given.shared?.answer ?? null,
        }
      : given;
  const saved = await db()
    .insert(feedback)
    .values({ id, userId: user.id, ...values })
    .onConflictDoUpdate({ target: feedback.id, set: values, setWhere: eq(feedback.userId, user.id) })
    .returning({ id: feedback.id });
  return saved.length ? NextResponse.json({ ok: true }) : fail(409, "This feedback can't be changed");
});
