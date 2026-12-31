import { readdirSync, readFileSync } from "fs";
import path from "path";
import { expect, type Page } from "@playwright/test";
import { FAKES_PORT, MAIL_DIR } from "./config";

export const PASSWORD = "secret123";
let counter = 0;
export const newEmail = (name: string) => `${name}${Date.now()}${counter++}@example.com`;

type Mail = { to: string; subject: string; text: string; html: string; headers?: Record<string, string> };

export function mailsTo(email: string): Mail[] {
  return readdirSync(MAIL_DIR)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => JSON.parse(readFileSync(path.join(MAIL_DIR, f), "utf8")) as Mail)
    .filter((m) => m.to === email);
}

/** The first link in the latest email to this address. */
export const latestLink = (email: string) => mailsTo(email).at(-1)!.text.match(/http\S+/)![0];

/** Each call uses its own address, so tests don't use up each other's limits. */
export async function ownIp(page: Page) {
  counter++;
  await page.context().setExtraHTTPHeaders({ "x-forwarded-for": `10.0.${counter >> 8}.${counter & 255}` });
}

export async function signUp(page: Page, email: string, password = PASSWORD) {
  await ownIp(page);
  await page.goto("/signup");
  await page.getByLabel("Full Name").fill("Test Person");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign Up", exact: true }).click();
  await expect(page.getByText("Check your email")).toBeVisible();
}

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/signin");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
}

/** A new account with a confirmed email, signed in on the dashboard. */
export async function newUser(page: Page, name = "user") {
  const email = newEmail(name);
  await signUp(page, email);
  await page.goto(latestLink(email));
  await page.getByRole("button", { name: "Confirm email" }).click();
  await expect(page.getByText("Your email is confirmed.")).toBeVisible();
  await signIn(page, email);
  await expect(page.getByRole("button", { name: "Add Expense" })).toBeVisible();
  return email;
}

/** Calls the API as the signed-in user. */
export const api = (page: Page, method: string, url: string, body?: unknown) =>
  page.evaluate(
    async ([method, url, body]) => {
      const res = await fetch(url as string, {
        method: method as string,
        ...(body === null ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
      });
      return { status: res.status, body: await res.json().catch(() => null) };
    },
    [method, url, body ?? null]
  );

export async function gemini(mode?: "ok" | "down" | "bad" | "main-busy" | "main-breaks" | "all-busy" | "slow"): Promise<string[]> {
  const res = await fetch(`http://127.0.0.1:${FAKES_PORT}/control${mode ? `?gemini=${mode}` : ""}`);
  return res.json();
}

export const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
export const alert = (page: Page) => page.getByRole("main").first().getByRole("alert");
