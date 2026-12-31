import { NextResponse } from "next/server";
import { withErrors } from "@/lib/api";
import { sendAuthLink } from "@/lib/authLinks";
import { mailRequest } from "@/lib/mailRequest";
import { findUserByEmail, isEmailVerified } from "@/lib/users";

/** Always gives the same answer, so it can't be used to find out who has an account. */
export const POST = withErrors(async (req) => {
  const checked = await mailRequest(req);
  if (checked instanceof Response) return checked;
  const user = await findUserByEmail(checked.email);
  if (user && !isEmailVerified(user)) await sendAuthLink("verify", user);
  return NextResponse.json({ ok: true });
});
