"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import AuthPage, { authLink, Field, Or } from "../components/AuthPage";
import GoogleButton from "../components/GoogleButton";
import Notice from "../components/Notice";
import { accent, primary, secondary } from "../components/styles";
import { messageOf, request } from "@/lib/client";
import { NotVerifiedError, signInAsDemo, signInMessage, signInWithPassword } from "@/lib/signIn";

export default function SignInPage() {
  return (
    <Suspense>
      <SignInForm />
    </Suspense>
  );
}

function SignInForm() {
  const { status } = useSession();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  // Google logins come back to this page with ?error=… when they fail.
  const code = useSearchParams().get("error");
  const [error, setError] = useState(code ? signInMessage(code) : "");
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [info, setInfo] = useState("");

  useEffect(() => {
    if (status === "authenticated") router.push("/dashboard");
  }, [status, router]);

  async function run(task: () => Promise<void>) {
    setLoading(true);
    setError("");
    setInfo("");
    setUnconfirmed(false);
    try {
      await task();
    } catch (err) {
      setError(messageOf(err));
      setUnconfirmed(err instanceof NotVerifiedError);
    } finally {
      setLoading(false);
    }
  }

  const login = (task: () => Promise<void>) =>
    run(async () => {
      await task();
      router.push("/dashboard");
    });

  const resend = () =>
    run(async () => {
      await request("/api/auth/resend-verification", "POST", { email });
      setInfo(`We've sent a new link to ${email}.`);
    });

  return (
    <AuthPage
      title="Welcome Back"
      intro="Sign in to access your FinWise dashboard"
      footer={
        <>
          Don’t have an account?{" "}
          <Link href="/signup" className={authLink}>
            Sign up
          </Link>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          login(() => signInWithPassword(email, password));
        }}
      >
        {error && <Notice>{error}</Notice>}
        {info && <Notice tone="success">{info}</Notice>}
        {unconfirmed && (
          <button type="button" disabled={loading} onClick={resend} className={`${secondary} w-full`}>
            Send a new confirmation link
          </button>
        )}
        <Field id="email" name="Email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field id="password" name="Password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <p className="text-right">
          <Link href="/forgot-password" className={authLink}>
            Forgot password?
          </Link>
        </p>
        <button type="submit" disabled={loading} className={`${primary} w-full`}>
          {loading ? "Signing in…" : "Sign In"}
        </button>
      </form>
      <Or />
      <GoogleButton>Continue with Google</GoogleButton>
      <button type="button" disabled={loading} className={`${accent} w-full`} onClick={() => login(signInAsDemo)}>
        Try Demo
      </button>
    </AuthPage>
  );
}
