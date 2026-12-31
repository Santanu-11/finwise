import { NextResponse } from "next/server";
import bcrypt from "bcrypt";
import { users } from "@/db/schema";
import { fail, withErrors } from "@/lib/api";
import { sendAuthLink } from "@/lib/authLinks";
import { db } from "@/lib/db";
import { canSendMail } from "@/lib/mail";
import { clientIp, takeAttempt } from "@/lib/rateLimit";
import { findUserByEmail } from "@/lib/users";
import { firstIssue, registerSchema } from "@/lib/validation";

const TAKEN = "This email already has an account. Sign in instead.";

export const POST = withErrors(async (req) => {
  const parsed = registerSchema.safeParse(await req.json());
  if (!parsed.success) return fail(400, firstIssue(parsed.error));
  const { name, email, password } = parsed.data;

  const ip = clientIp(req.headers.get("x-forwarded-for"));
  if (!(await takeAttempt("register", ip))) return fail(429, "Too many sign-ups. Please try again in an hour.");

  const existing = await findUserByEmail(email);
  if (existing?.mustVerifyEmail) {
    // Its password is kept: whoever owns the email can replace it with "Forgot password".
    return fail(409, "This email has signed up but isn't confirmed yet. Use “Forgot password” on the sign-in page to confirm it and choose a new password.");
  }
  if (existing) return fail(409, TAKEN);

  // Without an email service there is no way to confirm, so the account works right away.
  const verify = canSendMail();
  if (!verify) console.warn("Sign-up without email confirmation: SMTP_HOST and MAIL_FROM are not set");
  const [user] = await db()
    .insert(users)
    .values({ name, email, password: await bcrypt.hash(password, 10), mustVerifyEmail: verify })
    .onConflictDoNothing()
    .returning();
  if (!user) return fail(409, TAKEN); // somebody else was a moment faster
  if (!verify) return NextResponse.json({ verify: false });

  try {
    await takeAttempt("mailPerEmail", email);
    await sendAuthLink("verify", user);
  } catch (err) {
    console.error("Confirmation email failed:", err instanceof Error ? err.message : err);
    return fail(502, "Your account was created, but the confirmation email couldn't be sent. Sign in to get a new one.");
  }
  return NextResponse.json({ verify: true });
});
