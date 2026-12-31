"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import AuthPage, { authLink, Field, Or } from "../components/AuthPage";
import GoogleButton from "../components/GoogleButton";
import Notice from "../components/Notice";
import { primary } from "../components/styles";
import { messageOf, request } from "@/lib/client";
import { signInWithPassword } from "@/lib/signIn";

export default function SignUpPage() {
  const { status } = useSession();
  const router = useRouter();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState("");
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [key]: e.target.value });

  useEffect(() => {
    if (status === "authenticated") router.push("/dashboard");
  }, [status, router]);

  async function handleSignUp(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const { verify } = await request<{ verify: boolean }>("/api/auth/register", "POST", form);
      if (verify) {
        setSentTo(form.email);
      } else {
        await signInWithPassword(form.email, form.password);
        router.push("/dashboard");
      }
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setLoading(false);
    }
  }

  if (sentTo) {
    return (
      <AuthPage title="Check your email">
        <p className="text-lg text-body">
          We&apos;ve sent a link to <strong className="text-ink">{sentTo}</strong>. Open it to confirm your email, then sign in.
        </p>
        <p className="text-muted">
          Nothing there after a few minutes? Look in your spam folder, or{" "}
          <Link href="/signin" className={authLink}>
            sign in
          </Link>{" "}
          to get a new link.
        </p>
      </AuthPage>
    );
  }

  return (
    <AuthPage
      title="Create Your FinWise Account"
      intro="Start managing your expenses smarter today."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/signin" className={authLink}>
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSignUp} className="space-y-4">
        {error && <Notice>{error}</Notice>}
        <Field id="name" name="Full Name" autoComplete="name" value={form.name} onChange={set("name")} />
        <Field id="email" name="Email" type="email" autoComplete="email" placeholder="you@example.com" value={form.email} onChange={set("email")} />
        <Field id="password" name="Password" type="password" autoComplete="new-password" help="At least 6 characters" value={form.password} onChange={set("password")} />
        <button type="submit" disabled={loading} className={`${primary} w-full`}>
          {loading ? "Creating…" : "Sign Up"}
        </button>
      </form>
      <Or />
      <GoogleButton>Sign up with Google</GoogleButton>
    </AuthPage>
  );
}
