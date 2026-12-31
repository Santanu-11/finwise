import { NextResponse } from "next/server";
import { fail, withUser } from "@/lib/api";
import { sendDigest } from "@/lib/digestJob";
import { canSendMail } from "@/lib/mail";
import { takeAttempt } from "@/lib/rateLimit";

/** Sends the user their own digest right now, to see what it looks like. */
export const POST = withUser(async (_req, user) => {
  if (user.isDemo) return fail(403, "The demo account can't receive email");
  if (!canSendMail()) return fail(503, "Email isn't set up on this server yet");
  if (!user.emailVerified) return fail(403, "Confirm your email first");
  if (!(await takeAttempt("mailPerEmail", user.email))) return fail(429, "Too many emails. Please try again in an hour.");
  try {
    await sendDigest(user, new Date().toISOString().slice(0, 10), true);
  } catch (err) {
    console.error("Sample digest failed:", err instanceof Error ? err.message : err);
    return fail(502, "The email couldn't be sent. Please try again later.");
  }
  return NextResponse.json({ ok: true });
});
