import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { users } from "@/db/schema";
import { fail, withErrors } from "@/lib/api";
import { redeemAuthLink } from "@/lib/authLinks";
import { db } from "@/lib/db";
import { verifiedNow } from "@/lib/users";
import { firstIssue, tokenSchema } from "@/lib/validation";

export const POST = withErrors(async (req) => {
  const parsed = z.object({ token: tokenSchema }).safeParse(await req.json());
  if (!parsed.success) return fail(400, firstIssue(parsed.error));
  const userId = await redeemAuthLink("verify", parsed.data.token);
  if (!userId) return fail(400, "This link has expired or was already used. Sign in to get a new one.");
  await db().update(users).set(verifiedNow()).where(eq(users.id, userId));
  return NextResponse.json({ ok: true });
});
