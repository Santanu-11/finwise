import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { users } from "@/db/schema";
import { fail, isAdmin, withUser, type CurrentUser } from "@/lib/api";
import { db } from "@/lib/db";
import { canSendMail } from "@/lib/mail";
import type { Settings } from "@/lib/types";

const settingsOf = (user: CurrentUser): Settings => ({
  email: user.email,
  isDemo: user.isDemo,
  isAdmin: isAdmin(user),
  emailVerified: user.emailVerified,
  hasPassword: user.hasPassword,
  currency: user.money.currency,
  weeklyDigest: user.weeklyDigest,
  emailAvailable: canSendMail(),
});

export const GET = withUser(async (_req, user) => NextResponse.json({ settings: settingsOf(user) }));

export const PATCH = withUser(async (req, user) => {
  const parsed = z.object({ weeklyDigest: z.boolean() }).safeParse(await req.json());
  if (!parsed.success) return fail(400, "Choose whether you want the weekly digest");
  const { weeklyDigest } = parsed.data;
  if (user.isDemo) return fail(403, "The demo account is shared, so its settings can't be changed");
  if (weeklyDigest && !canSendMail()) return fail(503, "Email isn't set up on this server yet");
  if (weeklyDigest && !user.emailVerified) return fail(403, "Confirm your email first");
  await db().update(users).set({ weeklyDigest }).where(eq(users.id, user.id));
  return NextResponse.json({ settings: settingsOf({ ...user, weeklyDigest }) });
});
