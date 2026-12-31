"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import AuthPage, { authLink, BrokenLink, Field } from "../components/AuthPage";
import Notice from "../components/Notice";
import { primary } from "../components/styles";
import { messageOf, request } from "@/lib/client";
import { signInWithPassword } from "@/lib/signIn";

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetForm />
    </Suspense>
  );
}

function ResetForm() {
  const token = useSearchParams().get("token");
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const { email } = await request<{ email: string }>("/api/auth/reset-password", "POST", { token, password });
      await signInWithPassword(email, password);
      router.push("/dashboard");
    } catch (err) {
      setError(messageOf(err));
      setLoading(false);
    }
  }

  return (
    <AuthPage
      title="Choose a new password"
      intro="You'll be signed out everywhere else."
      footer={
        <Link href="/forgot-password" className={authLink}>
          Ask for a new link
        </Link>
      }
    >
      {token ? (
        <form onSubmit={submit} className="space-y-4">
          {error && <Notice>{error}</Notice>}
          <Field id="password" name="New password" type="password" autoComplete="new-password" help="At least 6 characters" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="submit" disabled={loading} className={`${primary} w-full`}>
            {loading ? "Saving…" : "Save password"}
          </button>
        </form>
      ) : (
        <BrokenLink />
      )}
    </AuthPage>
  );
}
