"use client";

import { useState } from "react";
import Dialog from "../components/Dialog";
import ExpenseForm from "../components/ExpenseForm";
import ExpenseTable from "../components/ExpenseTable";
import FileCsvImport from "../components/FileCsvImport";
import MonthRiver from "../components/MonthRiver";
import Notice from "../components/Notice";
import Page, { Loading } from "../components/Page";
import SpendingCharts from "../components/SpendingCharts";
import { heading } from "../components/styles";
import { useApi } from "../hooks/useApi";
import { useSignedIn } from "../hooks/useAccount";
import { messageOf, request } from "@/lib/client";
import { todayLocal } from "@/lib/dates";
import type { BudgetPlan, Expense, SpendingTotal } from "@/lib/types";

const PAGE = 25;

export default function DashboardPage() {
  const { signedIn, settings, error: accountError } = useSignedIn();
  const [limit, setLimit] = useState(PAGE);
  const list = useApi<{ expenses: Expense[]; more: boolean }>(`/api/expenses?limit=${limit}`, signedIn);
  const totals = useApi<{ spending: SpendingTotal[] }>("/api/spending", signedIn);
  const budget = useApi<{ plan: BudgetPlan }>("/api/budget", signedIn);
  const error = accountError || list.error || totals.error;
  const ready = settings !== null;
  const [editing, setEditing] = useState<Expense | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState("");

  function reload() {
    list.reload();
    totals.reload();
  }

  async function onDelete(id: string) {
    setDeleteError("");
    try {
      await request(`/api/expenses/${id}`, "DELETE");
      reload();
    } catch (err) {
      setDeleteError(messageOf(err));
    }
  }

  /** Shows a month and brings the river into view, for the columns further down the page. */
  function showMonth(month: string) {
    setPicked(month);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const month = picked ?? todayLocal().slice(0, 7);

  return (
    <Page title="Dashboard" intro="See where this month's money goes, and add what you spend.">
      {(error || budget.error) && <Notice>{error || budget.error}</Notice>}
      {!(ready && list.data && totals.data && (budget.data || budget.error)) && !error && <Loading text="Loading your expenses…" />}

      {ready && list.data && totals.data && (budget.data || budget.error) && (
        <>
          <MonthRiver
            expenses={totals.data.spending}
            plan={budget.data?.plan ?? { monthlyIncome: null, limits: [] }}
            month={month}
            onMonth={setPicked}
          />
          <ExpenseForm onSaved={reload} />
          <FileCsvImport onImported={reload} />
          <SpendingCharts expenses={totals.data.spending} month={month} onMonth={showMonth} />
          <section className="space-y-4 pt-4">
            <h2 className={heading}>Recent expenses</h2>
            {deleteError && <Notice>{deleteError}</Notice>}
            <ExpenseTable
              expenses={list.data.expenses}
              more={list.data.more ? Math.min(PAGE * 2, totals.data.spending.reduce((n, t) => n + t.count, 0) - list.data.expenses.length) : 0}
              onMore={() => setLimit(limit + PAGE * 2)}
              onEdit={setEditing} onDelete={onDelete} />
          </section>
        </>
      )}

      {editing && (
        <Dialog title="Edit Expense" onClose={() => setEditing(null)}>
          <ExpenseForm
            expense={editing}
            onOutdated={reload}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              reload();
            }}
          />
        </Dialog>
      )}
    </Page>
  );
}
