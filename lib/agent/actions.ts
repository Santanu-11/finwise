import { z } from "zod";
import { budgetSchema, contributionSchema, currencySchema, expenseSchema } from "../validation";

const limit = budgetSchema.shape.limits.element;

/** Everything the agent may prepare. The amounts are in `currency`. */
export const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("add_expense"), expense: expenseSchema.extend({ currency: currencySchema }) }),
  limit.extend({ type: z.literal("set_budget"), currency: currencySchema }),
  contributionSchema.extend({ type: z.literal("add_to_goal"), goalId: z.string(), currency: currencySchema }),
]);
export type Action = z.infer<typeof actionSchema>;
