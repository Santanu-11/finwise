"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CATEGORIES } from "@/lib/categories";
import { isOutdated, messageOf, request, requestIds } from "@/lib/client";
import type { Suggestion } from "@/lib/categorizer";
import { CURRENCIES, CURRENCY_CODES, roundMoney, type Currency } from "@/lib/currency";
import { todayLocal } from "@/lib/dates";
import { snappy } from "@/lib/motion";
import type { Expense } from "@/lib/types";
import { useMoney } from "../hooks/useAccount";
import Notice from "./Notice";
import { card, input, label, primary, secondary } from "./styles";

const blank = (currency: Currency) => ({ category: "Food", amount: "", note: "", date: todayLocal(), currency, rate: "" });

/** Adds a new expense, or edits `expense` when one is given. */
export default function ExpenseForm({
  expense,
  onSaved,
  onOutdated,
  onCancel,
}: {
  expense?: Expense;
  onSaved: () => void;
  /** The expense was changed somewhere else in the meantime. */
  onOutdated?: () => void;
  onCancel?: () => void;
}) {
  const { currency: home, full } = useMoney();
  const [form, setForm] = useState(() =>
    expense
      ? {
          category: expense.category,
          amount: String(expense.source?.amount ?? expense.amount),
          note: expense.note ?? "",
          date: expense.date,
          currency: expense.source?.currency ?? home,
          // Enough digits to give back exactly the same amount when nothing is changed.
          rate: expense.source ? String(Number(expense.source.rate.toPrecision(12))) : "",
        }
      : blank(home)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [added, setAdded] = useState(0);
  const [rateNote, setRateNote] = useState("");
  const lookup = useRef(0);
  const [ids] = useState(requestIds);
  // Once somebody chose a category, their choice stays.
  const [chosen, setChosen] = useState(Boolean(expense));
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const note = form.note.trim();

  useEffect(() => {
    if (chosen || note.length < 3) return;
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const { suggestions } = await request<{ suggestions: (Suggestion | null)[] }>("/api/categorize", "POST", { notes: [note] });
        if (stale) return;
        const found = suggestions[0];
        setSuggestion(found);
        if (found) setForm((f) => ({ ...f, category: found.category }));
      } catch {
        // Only a convenience, so the form works the same without it.
      }
    }, 350);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [note, chosen]);

  const options = CATEGORIES.includes(form.category) ? CATEGORIES : [form.category, ...CATEGORIES];
  const id = (name: string) => `${expense ? "edit" : "add"}-${name}`;
  const foreign = form.currency !== home;
  const converted = foreign ? roundMoney(Number(form.amount) * Number(form.rate)) : 0;

  /** Fills in the rate of that day. It stays editable, because banks and cards use their own. */
  async function changeMoney(currency: Currency, date: string) {
    const current = ++lookup.current;
    setForm((f) => ({ ...f, currency, date, rate: "" }));
    setRateNote("");
    if (currency === home) return;
    setRateNote("Looking up the rate…");
    try {
      const { rate } = await request<{ rate: number }>(
        `/api/rates?from=${currency}&to=${home}&date=${date || todayLocal()}`
      );
      if (current !== lookup.current) return;
      setForm((f) => ({ ...f, rate: f.rate || String(rate) }));
      setRateNote("");
    } catch (err) {
      if (current === lookup.current) setRateNote(messageOf(err));
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const body = {
        category: form.category,
        amount: Number(form.amount),
        note: form.note,
        // The form starts on today, and clearing the date means today as well.
        date: form.date || todayLocal(),
        ...(foreign ? { currency: form.currency, rate: Number(form.rate) } : {}),
      };
      if (expense) await request(`/api/expenses/${expense.id}`, "PATCH", { ...body, version: expense.version });
      else await request("/api/expenses", "POST", { ...body, request: ids.of(body) });
      if (!expense) {
        ids.done();
        lookup.current++;
        setForm(blank(home));
        setChosen(false);
        setSuggestion(null);
        setAdded((n) => n + 1);
        setRateNote("");
      }
      onSaved();
    } catch (err) {
      setError(messageOf(err));
      if (isOutdated(err)) onOutdated?.();
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className={
        expense ? "grid grid-cols-1 gap-4 sm:grid-cols-2" : `${card} grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5`
      }
    >
      <div>
        <label htmlFor={id("category")} className={label}>
          Category
        </label>
        <select
          id={id("category")}
          className={input}
          value={form.category}
          onChange={(e) => {
            setChosen(true);
            setSuggestion(null);
            setForm({ ...form, category: e.target.value });
          }}
        >
          {options.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <p role="status" className={suggestion ? "mt-1.5 text-base text-muted" : "sr-only"}>
          {suggestion && (suggestion.from === "you" ? "The same as last time" : "Chosen from your note")}
        </p>
      </div>

      <div>
        <label htmlFor={id("amount")} className={label}>
          Amount
        </label>
        <div className="flex gap-2">
          <select
            id={id("currency")}
            aria-label="Currency"
            className={`${input} w-auto! shrink-0 px-2!`}
            value={form.currency}
            onChange={(e) => changeMoney(e.target.value as Currency, form.date)}
          >
            {CURRENCY_CODES.map((c) => (
              <option key={c} value={c} title={CURRENCIES[c]}>
                {c}
              </option>
            ))}
          </select>
          <input
            id={id("amount")}
            className={`${input} min-w-0`}
            type="number"
            inputMode="decimal"
            min="0.01"
            step="0.01"
            required
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
          />
        </div>
      </div>

      <div>
        <label htmlFor={id("date")} className={label}>
          Date
        </label>
        <input
          id={id("date")}
          className={input}
          type="date"
          value={form.date}
          onChange={(e) =>
            foreign ? changeMoney(form.currency, e.target.value) : setForm({ ...form, date: e.target.value })
          }
        />
      </div>

      <div>
        <label htmlFor={id("note")} className={label}>
          Note
        </label>
        <input
          id={id("note")}
          className={input}
          maxLength={500}
          value={form.note}
          onChange={(e) => setForm({ ...form, note: e.target.value })}
        />
      </div>

      <AnimatePresence initial={false}>
      {foreign && (
        <motion.div
          key="rate"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          transition={snappy}
          className="col-span-full flex flex-wrap items-center gap-x-2 gap-y-1 overflow-hidden text-body lg:order-last">
          <label htmlFor={id("rate")}>1 {form.currency} =</label>
          <input
            id={id("rate")}
            className={`${input} w-32!`}
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            required
            value={form.rate}
            onChange={(e) => setForm({ ...form, rate: e.target.value })}
          />
          <span>{home}</span>
          {converted > 0 && <strong className="text-ink">= {full(converted)}</strong>}
          {rateNote && <span className="text-muted">{rateNote}</span>}
        </motion.div>
      )}
      </AnimatePresence>

      <div className={`flex items-end justify-end gap-3 ${expense ? "sm:col-span-2" : "lg:items-start lg:pt-8"}`}>
        {onCancel && (
          <button type="button" onClick={onCancel} className={secondary}>
            Cancel
          </button>
        )}
        <button type="submit" disabled={saving} className={`${primary} relative`}>
          {added > 0 && !saving && <Added key={added} />}
          {expense ? (saving ? "Saving…" : "Save Changes") : saving ? "Adding…" : "Add Expense"}
        </button>
      </div>

      {error && (
        <div className="col-span-full lg:order-last">
          <Notice>{error}</Notice>
        </div>
      )}
    </form>
  );
}

/** A tick that jumps out of the button after an expense was added. */
function Added() {
  return (
    <motion.span
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-0 grid h-9 w-9 place-items-center rounded-full bg-good-fill text-white"
      initial={{ x: "-50%", y: 0, scale: 0 }}
      animate={{ x: "-50%", y: [0, -52, -58], scale: [0, 1.15, 1], opacity: [1, 1, 0] }}
      transition={{ duration: 1.3, times: [0, 0.3, 1] }}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <motion.path d="M5 13l4.500 4.500L19 8" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.15, duration: 0.3 }} />
      </svg>
    </motion.span>
  );
}
