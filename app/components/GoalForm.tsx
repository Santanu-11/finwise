"use client";

import { useState } from "react";
import { isOutdated, messageOf, request, requestIds } from "@/lib/client";
import type { Goal } from "@/lib/types";
import { useMoney } from "../hooks/useAccount";
import Notice from "./Notice";
import { input, label, primary, secondary } from "./styles";

const money = { type: "number", inputMode: "decimal", step: "0.01" } as const;

/** Creates a goal, or edits `goal` when one is given. */
export default function GoalForm({ goal, onSaved, onOutdated, onCancel }: { goal?: Goal; onSaved: () => void; onOutdated?: () => void; onCancel: () => void }) {
  const { currency } = useMoney();
  const [form, setForm] = useState({
    name: goal?.name ?? "",
    target: goal ? String(goal.target) : "",
    saved: "",
    targetDate: goal?.targetDate ?? "",
  });
  const [ids] = useState(requestIds);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [key]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    const body = { name: form.name, target: Number(form.target), targetDate: form.targetDate };
    try {
      if (goal) await request(`/api/goals/${goal.id}`, "PATCH", { ...body, version: goal.version });
      else {
        const all = { ...body, saved: Number(form.saved) };
        await request("/api/goals", "POST", { ...all, request: ids.of(all) });
      }
      onSaved();
    } catch (err) {
      setError(messageOf(err));
      if (isOutdated(err)) onOutdated?.();
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label htmlFor="goal-name" className={label}>
          What are you saving for?
        </label>
        <input id="goal-name" className={input} required minLength={2} maxLength={60} value={form.name} onChange={set("name")} />
      </div>
      <div>
        <label htmlFor="goal-target" className={label}>
          Target ({currency})
        </label>
        <input id="goal-target" {...money} min="0.01" className={input} required value={form.target} onChange={set("target")} />
      </div>
      {!goal && (
        <div>
          <label htmlFor="goal-saved" className={label}>
            Already saved ({currency})
          </label>
          <input id="goal-saved" {...money} min="0" className={input} placeholder="0" value={form.saved} onChange={set("saved")} />
        </div>
      )}
      <div>
        <label htmlFor="goal-date" className={label}>
          Reach it by (optional)
        </label>
        <input id="goal-date" type="date" className={input} value={form.targetDate} onChange={set("targetDate")} />
      </div>
      {error && (
        <div className="sm:col-span-2">
          <Notice>{error}</Notice>
        </div>
      )}
      <div className="flex justify-end gap-3 sm:col-span-2">
        <button type="button" onClick={onCancel} className={secondary}>
          Cancel
        </button>
        <button type="submit" disabled={saving} className={primary}>
          {saving ? "Saving…" : goal ? "Save Changes" : "Add Goal"}
        </button>
      </div>
    </form>
  );
}
