import type { NextRequest } from "next/server";
import { z } from "zod";
import { fail } from "./api";
import { canSendMail } from "./mail";
import { clientIp, takeAttempt } from "./rateLimit";
import { emailSchema, firstIssue } from "./validation";

/** Shared checks for "send me a link" requests. Returns the email address or an error response. */
export async function mailRequest(req: NextRequest): Promise<{ email: string } | Response> {
  const parsed = z.object({ email: emailSchema }).safeParse(await req.json());
  if (!parsed.success) return fail(400, firstIssue(parsed.error));
  if (!canSendMail()) return fail(503, "Email isn't set up on this server yet, so we can't send you a link");
  const { email } = parsed.data;
  const ip = clientIp(req.headers.get("x-forwarded-for"));
  const allowed = (await takeAttempt("mailPerIp", ip)) && (await takeAttempt("mailPerEmail", email));
  return allowed ? { email } : fail(429, "Too many emails. Please try again in an hour.");
}
