"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { messageOf } from "@/lib/client";
import AuthPage, { authLink, BrokenLink } from "./AuthPage";
import Notice from "./Notice";
import { primary } from "./styles";

/**
 * A page behind an email link. It waits for a click, because mail scanners
 * open links by themselves and would otherwise use them up.
 */
export default function ConfirmLink({
  title,
  text,
  button,
  done,
  next,
  onConfirm,
}: {
  title: string;
  text: string;
  button: string;
  done: string;
  next: { href: string; name: string };
  onConfirm: (token: string) => Promise<unknown>;
}) {
  const token = useSearchParams().get("token");
  const [state, setState] = useState<"waiting" | "busy" | "done">("waiting");
  const [error, setError] = useState("");

  async function confirm() {
    if (!token) return;
    setState("busy");
    setError("");
    try {
      await onConfirm(token);
      setState("done");
    } catch (err) {
      setError(messageOf(err));
      setState("waiting");
    }
  }

  return (
    <AuthPage
      title={title}
      footer={
        <Link href={next.href} className={authLink}>
          {next.name}
        </Link>
      }
    >
      {!token ? (
        <BrokenLink />
      ) : state === "done" ? (
        <Notice tone="success">{done}</Notice>
      ) : (
        <>
          <p className="text-lg text-body">{text}</p>
          {error && <Notice>{error}</Notice>}
          <button onClick={confirm} disabled={state === "busy"} className={`${primary} w-full`}>
            {button}
          </button>
        </>
      )}
    </AuthPage>
  );
}
