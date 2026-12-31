import { NextResponse } from "next/server";
import { actionSchema } from "@/lib/agent/actions";
import { runAction } from "@/lib/agent/runAction";
import { fail, withUser } from "@/lib/api";
import { ConversionError } from "@/lib/expenses";
import { firstIssue, requestSchema } from "@/lib/validation";

/** Carries out a change that the agent prepared. Only the user's button calls this, the agent can't. */
export const POST = withUser(async (req, user) => {
  const body = await req.json();
  const action = actionSchema.safeParse(body);
  const request = requestSchema.safeParse(body);
  if (!action.success) return fail(400, firstIssue(action.error));
  if (!request.success) return fail(400, firstIssue(request.error));
  try {
    return (await runAction(action.data, user, request.data.request)) ?? NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof ConversionError) return fail(422, err.message);
    throw err;
  }
});
