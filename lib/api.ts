import { createHash } from "crypto";
import { after, NextResponse, type NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { eq } from "drizzle-orm";
import { users, type User } from "@/db/schema";
import { authOptions } from "./auth";
import { isCurrency, DEFAULT_CURRENCY, type MoneyView } from "./currency";
import { db, withoutValues } from "./db";
import { DEMO_EMAIL } from "./demoAccount";
import { recordError } from "./errors";
import { isEmailVerified } from "./users";

/** Ids from an address can be anything, and PostgreSQL refuses to compare what isn't a UUID. */
export const isId = (id: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);

export const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export const changedElsewhere = (what: string) => fail(409, `This ${what} was changed in another tab or on another device. Close this, check the new values and try again.`);

/**
 * The id for something new. Sending the same request again gives the same id,
 * so a double click or a second try after a lost connection saves it only once.
 */
export function idFor(userId: string, request: string | undefined, row = 0) {
  if (!request) return crypto.randomUUID();
  const hash = createHash("sha256").update(`${userId}:${request}:${row}`).digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-8${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

/** Runs a route and turns any crash into a readable JSON error. */
export function withErrors<C>(handler: (req: NextRequest, ctx: C) => Promise<Response>) {
  return async (req: NextRequest, ctx: C): Promise<Response> => {
    // Browsers say when another website sends a request. Nothing here may be changed from there.
    if (req.method !== "GET" && req.headers.get("sec-fetch-site") === "cross-site") return fail(403, "This request came from another website");
    try {
      return await handler(req, ctx);
    } catch (err) {
      if (err instanceof SyntaxError) return fail(400, "The request could not be read");
      const cause = withoutValues(err);
      console.error(`${req.method} ${req.nextUrl.pathname} failed:`, cause);
      // A table or a column is missing.
      if (["42P01", "42703"].includes((cause as { code?: string })?.code ?? "")) console.error("👉 The database isn't up to date. Run: npm run db:migrate");
      after(() => recordError(`${req.method} ${req.nextUrl.pathname}`, cause));
      return fail(500, "Something went wrong. Please try again.");
    }
  };
}

export type CurrentUser = {
  id: string;
  email: string;
  name: string;
  isDemo: boolean;
  emailVerified: boolean;
  hasPassword: boolean;
  weeklyDigest: boolean;
  money: MoneyView;
};

/** The people in ADMIN_EMAILS. The address has to be confirmed, or anyone could sign up with it. */
export const isAdmin = (user: CurrentUser) =>
  !user.isDemo && user.emailVerified && (process.env.ADMIN_EMAILS ?? "").toLowerCase().split(",").map((e) => e.trim()).includes(user.email);

/** Like withErrors, but only for signed-in users whose session is still valid. */
export function withUser<C>(handler: (req: NextRequest, user: CurrentUser, ctx: C) => Promise<Response>) {
  return withErrors<C>(async (req, ctx) => {
    const session = await getServerSession(authOptions);
    const expired = () => fail(401, "Please sign in again");
    if (!session?.userId || !isId(session.userId)) return expired();
    const [user] = await db().select().from(users).where(eq(users.id, session.userId));
    if (!user || user.sessionVersion !== session.sessionVersion) return expired();
    return handler(
      req,
      {
        id: user.id,
        email: user.email,
        name: user.name ?? "",
        isDemo: user.email === DEMO_EMAIL,
        emailVerified: isEmailVerified(user),
        hasPassword: Boolean(user.password),
        weeklyDigest: user.weeklyDigest,
        money: moneyViewOf(user),
      },
      ctx
    );
  });
}

export const moneyViewOf = (user: Pick<User, "currency" | "conversions">): MoneyView => ({
  currency: isCurrency(user.currency) ? user.currency : DEFAULT_CURRENCY,
  conversions: user.conversions,
});
