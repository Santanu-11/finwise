"use client";

import { useMemo, useState } from "react";
import Papa from "papaparse";
import { messageOf, request, requestIds } from "@/lib/client";
import type { Suggestion } from "@/lib/categorizer";
import { readExpenses, type DateOrder } from "@/lib/csv";
import { formatDate, todayLocal } from "@/lib/dates";
import { formatMoney } from "@/lib/currency";
import { useMoney } from "../hooks/useAccount";
import { AnimatePresence, motion } from "framer-motion";
import { snappy } from "@/lib/motion";
import Icon from "./Icon";
import Notice from "./Notice";
import { card, primary, secondary } from "./styles";

type Records = Record<string, string | undefined>[];

const COLUMNS = ["category", "amount", "note", "date", "currency"];
const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

export default function FileCsvImport({ onImported }: { onImported: () => void }) {
  const [file, setFile] = useState<{ name: string; records: Records } | null>(null);
  const [order, setOrder] = useState<DateOrder | undefined>();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const { currency: home } = useMoney();
  const [suggested, setSuggested] = useState<Map<string, string> | null>(null);
  const preview = useMemo(() => (file ? readExpenses(file.records, home, order, suggested ?? undefined) : null), [file, home, order, suggested]);
  const fromNotes = suggested ? (preview?.uncategorized.filter((n) => suggested.has(n)).length ?? 0) : 0;
  const [ids] = useState(requestIds);
  const foreign = [...new Set(preview?.rows.flatMap((r) => r.currency ?? []))];

  function reset() {
    setFile(null);
    setOrder(undefined);
    setSuggested(null);
  }

  /** Looks for categories in the notes. Without them, these rows are simply saved as "Other". */
  async function suggest(records: Records) {
    const notes = [...new Set(readExpenses(records, home).uncategorized)].slice(0, 5000);
    if (notes.length === 0) return new Map<string, string>();
    try {
      const { suggestions } = await request<{ suggestions: (Suggestion | null)[] }>("/api/categorize", "POST", { notes });
      return new Map(notes.flatMap((note, i) => (suggestions[i] ? [[note, suggestions[i].category] as const] : [])));
    } catch {
      return new Map<string, string>();
    }
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    e.target.value = ""; // lets the same file be picked again after a fix
    if (!picked) return;
    reset();
    setMessage(null);
    Papa.parse<Record<string, string | undefined>>(picked, {
      header: true,
      complete: async ({ data, meta }) => {
        if (!meta.fields?.some((f) => f.trim().toLowerCase() === "amount")) {
          setMessage({ tone: "error", text: `${picked.name} has no "amount" column. The first line must hold the column names.` });
          return;
        }
        const found = await suggest(data);
        setSuggested(found);
        setFile({ name: picked.name, records: data });
      },
      error: () => setMessage({ tone: "error", text: `${picked.name} could not be read. Is it a CSV file?` }),
    });
  }

  async function importRows() {
    if (!preview) return;
    setSaving(true);
    setMessage(null);
    try {
      const rows = preview.rows.map((r) => ({ ...r, date: r.date ?? todayLocal() }));
      const { imported } = await request<{ imported: number }>("/api/expenses/import", "POST", { rows, request: ids.of(rows) });
      ids.done();
      const skipped = preview.problems.length ? ` ${count(preview.problems.length, "row")} skipped.` : "";
      setMessage({ tone: "success", text: `${count(imported, "expense")} imported.${skipped}` });
      reset();
      onImported();
    } catch (err) {
      setMessage({ tone: "error", text: messageOf(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={`${card} w-full space-y-4`}>
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
        <label className={`${secondary} cursor-pointer has-focus-visible:border-link has-focus-visible:ring-4 has-focus-visible:ring-link/30`}>
          <input id="csvUpload" type="file" accept=".csv,text/csv" onChange={handleFile} className="sr-only" />
          <Icon name="file" />
          Upload CSV
        </label>
        <p className="text-muted">
          <span className="font-medium text-body">Expected columns:</span>{" "}
          {COLUMNS.map((c, i) => (
            <span key={c}>
              {i > 0 && ", "}
              <span className="font-semibold text-body">{c}</span>
            </span>
          ))}
        </p>
      </div>

      {message && <Notice tone={message.tone}>{message.text}</Notice>}

      <AnimatePresence initial={false}>
      {file && preview && (
        <motion.div
          key={file.name}
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          transition={snappy}
          className="overflow-hidden rounded-2xl bg-canvas text-body"
        >
        <div className="space-y-3 p-5">
          <p className="font-semibold text-ink">
            {file.name}: {count(preview.rows.length, "expense")} ready to import
            {preview.problems.length > 0 && `, ${count(preview.problems.length, "row")} will be skipped`}
          </p>

          {(preview.ambiguousDates || order) && (
            <label className="flex flex-wrap items-center gap-2">
              Dates in this file are written as
              <select
                value={preview.dateOrder}
                onChange={(e) => setOrder(e.target.value as DateOrder)}
                className="rounded-lg border border-line-strong bg-field px-2 py-1"
              >
                <option value="DMY">day/month/year</option>
                <option value="MDY">month/day/year</option>
              </select>
            </label>
          )}

          {preview.undated > 0 && (
            <p>{count(preview.undated, "expense")} without a date will be saved with today&apos;s date.</p>
          )}

          {preview.uncategorized.length > 0 && (
            <p>
              {fromNotes > 0 && `${count(fromNotes, "category").replace(/categorys$/, "categories")} chosen from the notes. `}
              {preview.uncategorized.length > fromNotes && `${count(preview.uncategorized.length - fromNotes, "expense")} will be saved as Other, because the note isn't clear enough. `}
              You can change them after the import.
            </p>
          )}

          {foreign.length > 0 && (
            <p>
              Amounts in {foreign.join(", ")} will be converted to {home} at the rate of each day.
            </p>
          )}

          {preview.rows.length > 0 && (
            <ul className="space-y-1 text-muted">
              {preview.rows.slice(0, 3).map((r, i) => (
                <li key={i}>
                  {formatDate(r.date ?? todayLocal())} · {r.category} · {formatMoney(r.amount, r.currency ?? home)}
                </li>
              ))}
              {preview.rows.length > 3 && <li>…and {preview.rows.length - 3} more</li>}
            </ul>
          )}

          {preview.problems.length > 0 && (
            <ul className="max-h-40 space-y-1 overflow-y-auto text-bad">
              {preview.problems.map((p) => (
                <li key={p.line}>
                  Row {p.line}: {p.reason}
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap gap-3">
            <button onClick={importRows} disabled={saving || preview.rows.length === 0} className={primary}>
              {saving ? "Importing…" : `Import ${count(preview.rows.length, "expense")}`}
            </button>
            <button onClick={reset} disabled={saving} className={secondary}>
              Cancel
            </button>
          </div>
        </div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}
