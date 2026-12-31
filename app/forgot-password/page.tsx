"use client";

import Link from "next/link";
import { useState } from "react";
import AuthPage, { authLink, Field } from "../components/AuthPage";
import Notice from "../components/Notice";
import { primary } from "../components/styles";
import { messageOf, request } from "@/lib/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await request("/api/auth/forgot-password", "POST", { email });
      setSent(true);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthPage
      title="Forgot your password?"
      intro="We'll email you a link to choose a new one."
      footer={
        <Link href="/signin" className={authLink}>
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <Notice tone="success">
          If {email} has an account, a link is on its way. It lasts 1 hour. Look in your spam folder if you don&apos;t see it.
        </Notice>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {error && <Notice>{error}</Notice>}
          <Field id="email" name="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button type="submit" disabled={loading} className={`${primary} w-full`}>
            {loading ? "Sending…" : "Send link"}
          </button>
        </form>
      )}
    </AuthPage>
  );
}
