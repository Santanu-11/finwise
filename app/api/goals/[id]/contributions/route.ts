import { fail, withUser } from "@/lib/api";
import { formatMoney, roundMoney } from "@/lib/currency";
import { updateGoal } from "@/lib/goalStore";
import { contributionSchema, firstIssue, requestSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

/** Adds money to a goal, or takes it out when the amount is negative. */
export const POST = withUser<Context>(async (req, user, { params }) => {
  const parsed = contributionSchema.extend(requestSchema.shape).safeParse(await req.json());
  if (!parsed.success) return fail(400, firstIssue(parsed.error));
  return updateGoal((await params).id, user, (goal) => {
    const saved = roundMoney(goal.saved + parsed.data.amount);
    return saved < 0 ? `This goal only has ${formatMoney(goal.saved, user.money.currency)} in it` : { saved };
  }, { request: parsed.data.request });
});
