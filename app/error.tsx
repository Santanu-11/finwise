"use client";

import { useEffect } from "react";
import { primary } from "./components/styles";

/** Shown instead of a page that crashed. */
export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    const report = { page: location.pathname.slice(0, 200), name: error.name.slice(0, 100), message: error.message.slice(0, 1000) };
    // Nothing more can be done if the report doesn't arrive either.
    fetch("/api/errors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(report) }).catch(() => {});
  }, [error]);

  return (
    <main className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="wide text-4xl font-bold text-ink">This page stopped working</h1>
      <p className="mb-8 mt-4 text-lg text-body">Everything you saved is still there. The problem was reported.</p>
      <button className={primary} onClick={reset}>
        Try again
      </button>
    </main>
  );
}
