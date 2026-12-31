import { createHash, randomBytes } from "crypto";
import { and, eq, gt } from "drizzle-orm";
import { authTokens } from "@/db/schema";
import { db } from "./db";
import { mailButton, mailLayout, sendMail, siteUrl } from "./mail";

type Kind = "verify" | "reset";

const LINKS = {
  verify: {
    hours: 24,
    page: "/verify-email",
    subject: "Confirm your email for FinWise",
    title: "Confirm your email",
    text: "Confirm that this is your email address to start using FinWise.",
    button: "Confirm email",
    lasts: "24 hours",
    ignore: "If you didn't sign up for FinWise, ignore this email and don't use the link.",
  },
  reset: {
    hours: 1,
    page: "/reset-password",
    subject: "Reset your FinWise password",
    title: "Choose a new password",
    text: "Use this link to choose a new password for your FinWise account.",
    button: "Choose a new password",
    lasts: "1 hour",
    ignore: "If you didn't ask for this, ignore this email. Your password stays the same.",
  },
};

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/** Emails a one-time link. Older links of the same kind stop working. */
export async function sendAuthLink(kind: Kind, user: { id: string; email: string }) {
  const link = LINKS[kind];
  const token = randomBytes(32).toString("base64url");
  const row = { hash: hash(token), expiresAt: new Date(Date.now() + link.hours * 3_600_000) };
  await db()
    .insert(authTokens)
    .values({ ...row, userId: user.id, kind })
    .onConflictDoUpdate({ target: [authTokens.userId, authTokens.kind], set: row });
  const url = siteUrl(`${link.page}?token=${token}`);
  const note = `The link works once and lasts ${link.lasts}. ${link.ignore}`;
  await sendMail({
    to: user.email,
    subject: link.subject,
    html: mailLayout(link.title, `<p>${link.text}</p>${mailButton(url, link.button)}<p style="color:#64748b;font-size:13px">${note}</p>`),
    text: `${link.text}\n\n${url}\n\n${note}`,
  });
}

/** Returns the user's id and uses the link up, or null if it's wrong, used or too old. */
export async function redeemAuthLink(kind: Kind, token: string) {
  const [used] = await db()
    .delete(authTokens)
    .where(and(eq(authTokens.hash, hash(token)), eq(authTokens.kind, kind), gt(authTokens.expiresAt, new Date())))
    .returning();
  return used?.userId ?? null;
}
