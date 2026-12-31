import { createHash, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { fail, withErrors } from "@/lib/api";
import { deleteOldTraces } from "@/lib/aiTrace";
import { deleteOldErrors } from "@/lib/errors";
import { sendAllDigests } from "@/lib/digestJob";
import { canSendMail } from "@/lib/mail";

export const maxDuration = 60;

/**
 * Called by Vercel on Monday, Tuesday and Wednesday (see vercel.json). Monday
 * sends the digests. The other two days only pick up what failed or didn't fit.
 */
export const GET = withErrors(async (req) => {
  const secret = process.env.CRON_SECRET;
  const given = createHash("sha256").update(req.headers.get("authorization") ?? "").digest();
  const wanted = createHash("sha256").update(`Bearer ${secret}`).digest();
  if (!secret || !timingSafeEqual(given, wanted)) return fail(401, "Not allowed");
  await Promise.all([deleteOldTraces(), deleteOldErrors()]);
  if (!canSendMail()) return fail(503, "Email isn't set up on this server yet");
  return NextResponse.json(await sendAllDigests(new Date().toISOString().slice(0, 10), Date.now() + 40_000));
});
