"use client";

import { AnimatePresence, motion } from "framer-motion";
import { categoryColor } from "@/lib/categoryColor";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/currency";
import { snappy } from "@/lib/motion";
import type { Expense } from "@/lib/types";
import { useMoney } from "../hooks/useAccount";
import { card, secondary } from "./styles";

const action = "rounded-full px-3 py-1.5 text-sm font-semibold transition-[background-color,transform] duration-200 active:scale-90";

export default function ExpenseTable({
  expenses,
  more,
  onMore,
  onEdit,
  onDelete,
}: {
  expenses: Expense[];
  /** How many older ones a click shows. 0 when there are none. */
  more: number;
  onMore: () => void;
  onEdit: (expense: Expense) => void;
  onDelete: (id: string) => void;
}) {
  const money = useMoney();

  return (
    <div className={`${card} p-2! sm:p-3!`}>
      <div className="relative overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="text-left text-muted">
              <th className="px-4 py-3 font-medium">Date</th>
              <th className="px-4 py-3 font-medium">Category</th>
              <th className="px-4 py-3 font-medium">Note</th>
              <th className="px-4 py-3 text-right font-medium">Amount</th>
              <th className="px-4 py-3">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {/* The first rows are simply there. Only later changes move. */}
            <AnimatePresence initial={false}>
              {expenses.map((e) => (
                <motion.tr
                  key={e.id}
                  className="border-t border-line transition-colors hover:bg-hover/50"
                  initial={{ opacity: 0, x: -28, backgroundColor: "rgba(255,194,51,0.55)" }}
                  animate={{ opacity: 1, x: 0, backgroundColor: "rgba(255,194,51,0)" }}
                  exit={{ opacity: 0, x: 60 }}
                  transition={{ ...snappy, backgroundColor: { duration: 1.8, ease: "easeOut" } }}
                >
                  <td className="whitespace-nowrap px-4 py-3 text-muted">{formatDate(e.date)}</td>
                  <td className="px-4 text-ink">
                    <span className="flex items-center gap-2.5 whitespace-nowrap">
                      <span className="h-5 w-1.5 rounded-full" style={{ backgroundColor: categoryColor(e.category) }} />
                      {e.category}
                    </span>
                  </td>
                  <td className="max-w-[220px] truncate px-4 text-muted" title={e.note}>
                    {e.note || "—"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 text-right font-semibold text-ink">
                    {money.full(e.amount)}
                    {e.source && (
                      <span className="block text-sm font-normal text-muted">
                        {formatMoney(e.source.amount, e.source.currency)}
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 text-right">
                    <button onClick={() => onEdit(e)} className={`${action} text-link hover:bg-link/15`}>
                      Edit
                    </button>
                    <button onClick={() => onDelete(e.id)} className={`${action} text-bad hover:bg-bad-soft`}>
                      Delete
                    </button>
                  </td>
                </motion.tr>
              ))}
            </AnimatePresence>
            {expenses.length === 0 && (
              <tr>
                <td colSpan={5} className="border-t border-line px-4 py-10 text-center text-lg text-muted">
                  No expenses recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {more > 0 && (
        <div className="p-4 text-center">
          <button onClick={onMore} className={secondary}>
            Show {more} more
          </button>
        </div>
      )}
    </div>
  );
}
