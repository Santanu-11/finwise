import { NextResponse } from "next/server";
import bcrypt from "bcrypt";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { authTokens, users } from "@/db/schema";
import { fail, withErrors } from "@/lib/api";
import { redeemAuthLink } from "@/lib/authLinks";
import { db } from "@/lib/db";
import { clearAttempts, clientIp } from "@/lib/rateLimit";
import { nextSession, verifiedNow } from "@/lib/users";
import { firstIssue, passwordSchema, tokenSchema } from "@/lib/validation";

export const POST = withErrors(async (req) => {
  // Checked before the link is used up, so a password that is too short can be corrected.
  const parsed = z.object({ token: tokenSchema, password: passwordSchema }).safeParse(await req.json());
  if (!parsed.success) return fail(400, firstIssue(parsed.error));
  const userId = await redeemAuthLink("reset", parsed.data.token);
  if (!userId) return fail(400, "This link has expired or was already used. Ask for a new one.");

  // Opening the link also proves who owns the email. Every open session is signed out.
  const password = await bcrypt.hash(parsed.data.password, 10);
  const [user] = await db()
    .update(users)
    .set({ ...verifiedNow(), ...nextSession, password })
    .where(eq(users.id, userId))
    .returning();
  if (!user) return fail(400, "This account no longer exists");
  await db().delete(authTokens).where(eq(authTokens.userId, userId));
  const ip = clientIp(req.headers.get("x-forwarded-for"));
  await clearAttempts("loginPerEmail", `${user.email}|${ip}`);
  return NextResponse.json({ ok: true, email: user.email });
});
