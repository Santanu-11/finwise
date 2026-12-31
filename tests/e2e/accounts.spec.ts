import { expect, test } from "@playwright/test";
import bcrypt from "bcrypt";
import { authOptions } from "../../lib/auth";
import { users } from "../../db/schema";
import { db } from "../../lib/db";
import { appEnv } from "./config";
import { alert, api, latestLink, mailsTo, newEmail, newUser, ownIp, PASSWORD, signIn, signUp } from "./helpers";

test.beforeAll(() => Object.assign(process.env, appEnv));

/** What NextAuth does after Google has confirmed who somebody is. */
async function googleLogin(email: string) {
  const callbacks = authOptions.callbacks as unknown as Record<string, (args: unknown) => Promise<unknown>>;
  const profile = { email, name: "Real Owner", email_verified: true };
  return callbacks.jwt({ token: {}, account: { provider: "google" }, profile, user: { id: "google" } });
}

test("a new account has to confirm its email first", async ({ page }) => {
  const email = newEmail("new");
  await signUp(page, email);
  await signIn(page, email);
  await expect(alert(page)).toContainText("Confirm your email first");

  const first = latestLink(email);
  await page.getByRole("button", { name: "Send a new confirmation link" }).click();
  await expect(page.getByText("We've sent a new link")).toBeVisible();
  await page.goto(first);
  await page.getByRole("button", { name: "Confirm email" }).click();
  await expect(alert(page)).toContainText("expired or was already used");

  await page.goto(latestLink(email));
  await page.getByRole("button", { name: "Confirm email" }).click();
  await expect(page.getByText("Your email is confirmed.")).toBeVisible();
  await signIn(page, email);
  await expect(page).toHaveURL(/dashboard/);
});

test("mistakes are explained", async ({ page }) => {
  await ownIp(page);
  await signIn(page, "nobody@example.com", "wrong-password");
  await expect(alert(page)).toContainText("Wrong email or password");

  await page.goto("/signup");
  await page.getByLabel("Full Name").fill("Test Person");
  await page.getByLabel("Email").fill(newEmail("short"));
  await page.getByLabel("Password").fill("123");
  await page.getByRole("button", { name: "Sign Up", exact: true }).click();
  await expect(alert(page)).toContainText("at least 6 characters");
});

test("a password reset works once and signs out other browsers", async ({ page, browser }) => {
  const email = await newUser(page, "reset");
  const other = await (await browser.newContext()).newPage();
  await ownIp(other);
  await other.goto("/signin");
  await other.getByRole("link", { name: "Forgot password?" }).click();
  await other.waitForURL("**/forgot-password");
  await other.getByLabel("Email").fill(email.toUpperCase());
  await other.getByRole("button", { name: "Send link" }).click();
  await expect(other.getByText("a link is on its way")).toBeVisible();

  const link = latestLink(email);
  await other.goto(link);
  await other.getByLabel("New password").fill("short");
  await other.getByRole("button", { name: "Save password" }).click();
  await expect(alert(other)).toContainText("at least 6 characters");
  await other.getByLabel("New password").fill("brand-new-password");
  await other.getByRole("button", { name: "Save password" }).click();
  await expect(other).toHaveURL(/dashboard/);

  await page.reload();
  await expect(page).toHaveURL(/signin\?error=SessionExpired/);
  await signIn(page, email, PASSWORD);
  await expect(alert(page)).toContainText("Wrong email or password");

  const again = await api(other, "POST", "/api/auth/reset-password", {
    token: new URL(link).searchParams.get("token"),
    password: "another-password",
  });
  expect(again.status).toBe(400);
});

test("accounts made without an email service can confirm later, and capitals don't matter", async ({ page }) => {
  const email = newEmail("early");
  await db().insert(users).values({ email, password: await bcrypt.hash(PASSWORD, 4) });
  await ownIp(page);
  await signIn(page, email.toUpperCase());
  await expect(page.getByRole("button", { name: "Add Expense" })).toBeVisible();
  await page.goto("/settings");
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByText("We've sent a confirmation link")).toBeVisible();
  await page.goto(latestLink(email));
  await page.getByRole("button", { name: "Confirm email" }).click();
  await expect(page.getByText("Your email is confirmed.")).toBeVisible();
});

test("asking for a reset doesn't reveal who has an account", async ({ page }) => {
  await ownIp(page);
  await page.goto("/forgot-password");
  const res = await api(page, "POST", "/api/auth/forgot-password", { email: "stranger@example.com" });
  expect(res).toEqual({ status: 200, body: { ok: true } });
  expect(mailsTo("stranger@example.com")).toHaveLength(0);
});

test("nobody can prepare an account for someone else's Google login", async ({ page }) => {
  const email = newEmail("victim");
  await signUp(page, email, "attacker-password");
  await googleLogin(email);
  await signIn(page, email, "attacker-password");
  await expect(alert(page)).toContainText("Wrong email or password");
});

test("a confirmed account keeps its password after a Google login", async ({ page }) => {
  const email = await newUser(page, "both");
  await googleLogin(email);
  await page.reload();
  await expect(page.getByRole("button", { name: "Add Expense" })).toBeVisible();
  await page.context().clearCookies();
  await signIn(page, email);
  await expect(page).toHaveURL(/dashboard/);
});

test("password guessing is stopped", async ({ page }) => {
  await ownIp(page);
  for (let i = 0; i < 10; i++) {
    await signIn(page, "guess@example.com", `guess-${i}`);
    await expect(alert(page)).toContainText("Wrong email or password");
  }
  await signIn(page, "guess@example.com", "guess-11");
  await expect(alert(page)).toContainText("Too many attempts");
});

test("a database query sent as the email is refused", async ({ page }) => {
  await ownIp(page);
  await page.goto("/");
  const session = await page.evaluate(async () => {
    const { csrfToken } = await (await fetch("/api/auth/csrf")).json();
    await fetch("/api/auth/callback/credentials", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ csrfToken, json: "true", email: { $gt: "" }, password: "secret123" }),
    });
    return (await fetch("/api/auth/session")).json();
  });
  expect(session).toEqual({});
});
