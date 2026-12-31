import { signIn } from "next-auth/react";
import { request } from "./client";

const MESSAGES: Record<string, string> = {
  CredentialsSignin: "Wrong email or password. If you usually sign in with Google, use “Continue with Google”.",
  TooManyAttempts: "Too many attempts. Please wait 15 minutes and try again.",
  EmailNotVerified: "Confirm your email first. Open the link we sent you, or get a new one below.",
  SessionExpired: "Your session has ended. Please sign in again.",
  Demo: "The demo couldn't be opened. Please try again in a minute.",
  AccessDenied: "Google couldn't confirm this email address, so we can't sign you in with it.",
  OAuthSignin: "Google sign-in isn't available right now. Please use your email and password.",
  OAuthCallback: "Google sign-in was cancelled or didn't finish. Please try again.",
};

export const signInMessage = (code: string) => MESSAGES[code] ?? "We couldn't sign you in. Please try again.";

export class NotVerifiedError extends Error {}

/** Throws an Error with a readable message when the login fails. */
export async function signInWithPassword(email: string, password: string) {
  const res = await signIn("credentials", { email, password, redirect: false });
  if (res?.error === "EmailNotVerified") throw new NotVerifiedError(signInMessage(res.error));
  if (!res?.ok || res.error) throw new Error(signInMessage(res?.error ?? ""));
}

export async function signInAsDemo() {
  const demo = await request<{ demoEmail: string; demoPassword: string }>("/api/auth/demo", "POST");
  await signInWithPassword(demo.demoEmail, demo.demoPassword);
}
