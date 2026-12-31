import { eq, sql } from "drizzle-orm";
import { users, type User } from "@/db/schema";
import { db } from "./db";

export async function findUserByEmail(email: string): Promise<User | null> {
  const [user] = await db().select().from(users).where(eq(users.email, email.trim().toLowerCase()));
  return user ?? null;
}

/** Accounts without a password were created by Google, which confirms the address itself. */
export const isEmailVerified = (user: Pick<User, "emailVerified" | "password">) =>
  Boolean(user.emailVerified) || !user.password;

/** Marks the address as confirmed, for example after the link in our email was used. */
export const verifiedNow = () => ({ emailVerified: new Date(), mustVerifyEmail: false });

/** Signs the user out everywhere. */
export const nextSession = { sessionVersion: sql`${users.sessionVersion} + 1` };

/**
 * Finds or creates the account for a Google login.
 *
 * Google proves who owns the email address. If the account has a password but
 * its email was never confirmed, somebody else may have set that password, so
 * it is removed and every open session of the account is signed out.
 */
export async function userForGoogleLogin(email: string, name?: string | null): Promise<User> {
  const [created] = await db()
    .insert(users)
    .values({ email: email.trim().toLowerCase(), name, emailVerified: new Date() })
    .onConflictDoNothing()
    .returning();
  if (created) return created;

  const existing = await findUserByEmail(email);
  if (!existing) throw new Error("The account disappeared during the Google login");
  if (existing.emailVerified) return existing;
  const [updated] = await db()
    .update(users)
    .set({ ...verifiedNow(), ...(existing.password ? { password: null, ...nextSession } : {}) })
    .where(eq(users.id, existing.id))
    .returning();
  return updated;
}
