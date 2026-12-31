import { NextResponse } from "next/server";
import { changedElsewhere, fail, withUser } from "@/lib/api";
import { getPlan, savePlan } from "@/lib/plan";
import { budgetSchema, firstIssue, versionSchema } from "@/lib/validation";

export const GET = withUser(async (_req, user) => {
  return NextResponse.json({ plan: await getPlan(user.id, user.money) });
});

export const PUT = withUser(async (req, user) => {
  const parsed = budgetSchema.extend(versionSchema.shape).safeParse(await req.json());
  if (!parsed.success) return fail(400, firstIssue(parsed.error));
  if (!(await savePlan(user.id, user.money.currency, parsed.data, parsed.data.version))) return changedElsewhere("budget");
  return NextResponse.json({ plan: await getPlan(user.id, user.money) });
});
