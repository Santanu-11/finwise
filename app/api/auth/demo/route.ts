import { NextResponse } from "next/server";
import { fail, withErrors } from "@/lib/api";
import { DEMO_PASSWORD, ensureDemoUser } from "@/lib/demo";
import { DEMO_EMAIL } from "@/lib/demoAccount";
import { clientIp, takeAttempt } from "@/lib/rateLimit";

export const POST = withErrors(async (req) => {
  const ip = clientIp(req.headers.get("x-forwarded-for"));
  if (!(await takeAttempt("demo", ip))) return fail(429, "Too many demo logins. Please try again in an hour.");
  await ensureDemoUser();
  return NextResponse.json({ ok: true, demoEmail: DEMO_EMAIL, demoPassword: DEMO_PASSWORD });
});
