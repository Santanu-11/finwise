"use client";

import { useState } from "react";
import { signOut } from "next-auth/react";
import { messageOf, request } from "@/lib/client";
import type { Settings } from "@/lib/types";
import Dialog from "./Dialog";
import Notice from "./Notice";
import { card, heading, input, label, secondary } from "./styles";

/** Take everything along, or delete everything. */
export default function AccountData({ settings }: { settings: Settings }) {
  const [deleting, setDeleting] = useState(false);
  return (
    <section className={`${card} space-y-4`}>
      <h2 className={heading}>Your data</h2>
      <p className="text-body">Download your expenses for Excel, or everything that FinWise has stored about you.</p>
      <div className="flex flex-wrap gap-3">
        <a href="/api/account?format=csv" download className={secondary}>
          Expenses (CSV)
        </a>
        <a href="/api/account" download className={secondary}>
          Everything (JSON)
        </a>
      </div>
      {!settings.isDemo && (
        <button onClick={() => setDeleting(true)} className="font-semibold text-bad underline-offset-4 hover:underline">
          Delete my account
        </button>
      )}
      {deleting && (
        <Dialog title="Delete your account?" onClose={() => setDeleting(false)}>
          <DeleteForm settings={settings} onCancel={() => setDeleting(false)} />
        </Dialog>
      )}
    </section>
  );
}

function DeleteForm({ settings, onCancel }: { settings: Settings; onCancel: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await request("/api/account", "DELETE", { email, ...(settings.hasPassword ? { password } : {}) });
      await signOut({ callbackUrl: "/" });
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-body">This deletes your expenses, budgets, goals and settings at once. Nobody can bring them back, so download them first if you may need them.</p>
      <div>
        <label htmlFor="delete-email" className={label}>
          Type <strong className="break-all text-ink">{settings.email}</strong> to confirm
        </label>
        <input id="delete-email" type="email" autoComplete="off" required className={input} value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      {settings.hasPassword && (
        <div>
          <label htmlFor="delete-password" className={label}>
            Your password
          </label>
          <input id="delete-password" type="password" autoComplete="current-password" required className={input} value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
      )}
      {error && <Notice>{error}</Notice>}
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={onCancel} className={secondary}>
          Keep my account
        </button>
        <button type="submit" disabled={busy} className="rounded-full bg-bad px-5 py-2.5 font-semibold text-surface transition-transform active:scale-95 disabled:opacity-60">
          {busy ? "Deleting…" : "Delete everything"}
        </button>
      </div>
    </form>
  );
}
