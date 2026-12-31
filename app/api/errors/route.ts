import { NextResponse } from "next/server";
import { z } from "zod";
import { fail, withErrors } from "@/lib/api";
import { recordError } from "@/lib/errors";
import { clientIp, takeAttempt } from "@/lib/rateLimit";

const schema = z.object({ page: z.string().max(200), name: z.string().max(100), message: z.string().max(1000) });

/** A page that crashed in the browser reports itself here. */
export const POST = withErrors(async (req) => {
  const body = schema.safeParse(await req.json());
  if (!body.success) return fail(400, "This report can't be read");
  if (!(await takeAttempt("browserErrors", clientIp(req.headers.get("x-forwarded-for"))))) return fail(429, "Too many reports");
  // Only the path, because links in emails carry a secret after the question mark.
  await recordError(`Page ${body.data.page.split(/[?#]/)[0]}`, body.data);
  return NextResponse.json({ ok: true });
});
