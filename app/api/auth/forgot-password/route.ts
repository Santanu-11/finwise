import { NextResponse } from "next/server";
import { withErrors } from "@/lib/api";
import { sendAuthLink } from "@/lib/authLinks";
import { DEMO_EMAIL } from "@/lib/demoAccount";
import { mailRequest } from "@/lib/mailRequest";
import { findUserByEmail } from "@/lib/users";

/** Always gives the same answer, so it can't be used to find out who has an account. */
export const POST = withErrors(async (req) => {
  const checked = await mailRequest(req);
  if (checked instanceof Response) return checked;
  const user = await findUserByEmail(checked.email);
  if (user && user.email !== DEMO_EMAIL) await sendAuthLink("reset", user);
  return NextResponse.json({ ok: true });
});
