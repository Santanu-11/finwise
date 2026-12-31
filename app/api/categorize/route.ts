import { NextResponse } from "next/server";
import { and, desc, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { expenses } from "@/db/schema";
import { fail, withUser } from "@/lib/api";
import { suggestCategories } from "@/lib/categorizer";
import { db } from "@/lib/db";

const bodySchema = z.object({ notes: z.array(z.string().max(500)).min(1).max(5000) });

/** Suggests categories from notes. The model runs here, so no note is sent to another company. */
export const POST = withUser(async (req, user) => {
  const body = bodySchema.safeParse(await req.json());
  if (!body.success) return fail(400, "Send between 1 and 5,000 notes");
  const earlier = await db()
    .select({ note: expenses.note, category: expenses.category })
    .from(expenses)
    .where(and(eq(expenses.userId, user.id), ne(expenses.note, "")))
    .orderBy(desc(expenses.createdAt))
    .limit(3000);
  return NextResponse.json({ suggestions: suggestCategories(body.data.notes, earlier) });
});
