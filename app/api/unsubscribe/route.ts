import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { users } from "@/db/schema";
import { fail, isId, withErrors } from "@/lib/api";
import { db } from "@/lib/db";
import { readUnsubscribeToken } from "@/lib/digestJob";

/** Works without signing in. Mail apps also call this for their own unsubscribe button. */
export const POST = withErrors(async (req) => {
  const userId = readUnsubscribeToken(req.nextUrl.searchParams.get("token") ?? "");
  if (!userId || !isId(userId)) return fail(400, "This link isn't valid. You can turn the digest off in Settings.");
  await db().update(users).set({ weeklyDigest: false }).where(eq(users.id, userId));
  return NextResponse.json({ ok: true });
});
