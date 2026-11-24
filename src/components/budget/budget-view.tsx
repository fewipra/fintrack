"use client";

import { CalendarDays, WalletCards } from "lucide-react";

import { AppIcon } from "@/components/app/app-icon";
import { PageHeader } from "@/components/app/app-shell";
import { formatIdr } from "@/lib/finance/format";
import { useFinance } from "@/lib/finance/store";
import type { BudgetSummary } from "@/lib/finance/types";

export function BudgetView() {
  const { dashboard, budgets } = useFinance();
  const expenseCategories = [...budgets]
    .filter((budget) => budget.spentAmount > 0)
    .sort((a, b) => b.spentAmount - a.spentAmount);
  const spendingAccount = dashboard.accounts.find((account) => account.role === "spending");
  const totalExpense = dashboard.expenseTotal;

  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-7 lg:px-10 lg:py-10">
      <PageHeader title="Expenses" />
      <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-slate-400"><CalendarDays size={14} /> Pay cycle · {dashboard.cycleLabel}</p>

      <section className="mt-6 rounded-[1.7rem] bg-gradient-to-br from-emerald-500 via-emerald-600 to-emerald-800 px-6 py-6 text-white shadow-[0_18px_32px_-17px_rgba(4,120,87,0.65)]">
        <p className="text-xs font-semibold text-emerald-50/90">Total expenses this cycle</p>
        <p className="mt-1 text-3xl font-extrabold tracking-[-0.055em]">{formatIdr(totalExpense)}</p>
        <p className="mt-3 text-xs font-medium text-emerald-50/90">Expenses are automatically grouped by transaction category.</p>
      </section>

      <section className="mt-4 grid gap-3 sm:grid-cols-2">
        <Metric label="Total expenses" value={totalExpense} tone="rose" />
        <div className="rounded-2xl bg-emerald-50 px-4 py-3"><p className="text-[11px] font-bold text-emerald-700">Spending Account balance</p><p className="mt-1 break-words text-sm font-extrabold tabular-nums tracking-[-0.04em] text-emerald-900">{spendingAccount ? formatIdr(spendingAccount.currentBalance) : "Not available"}</p></div>
      </section>

      <section className="mt-7 rounded-[1.55rem] border border-slate-100 bg-white p-5 shadow-[0_14px_35px_-28px_rgba(15,23,42,0.35)]">
        <div className="flex items-start justify-between gap-3"><div><h2 className="text-base font-extrabold tracking-[-0.03em]">Expenses by category</h2><p className="mt-1 text-xs leading-5 text-slate-400">Each category shows the actual amount recorded in this pay cycle.</p></div><span className="grid h-10 w-10 place-items-center rounded-2xl bg-emerald-50 text-emerald-700"><WalletCards size={19} /></span></div>
        {expenseCategories.length === 0 ? <div className="mt-5 rounded-2xl bg-slate-50 px-4 py-5 text-sm leading-6 text-slate-500">No expenses in this cycle yet. Add an expense from the transaction menu to see it here.</div> : <div className="mt-5 space-y-3">{expenseCategories.map((budget) => <ExpenseCategoryRow key={budget.categoryId} budget={budget} />)}</div>}
      </section>

      <p className="mt-5 text-center text-xs leading-5 text-slate-400">An expense automatically reduces the source account selected in the transaction. Categories only group the recorded amounts.</p>
    </div>
  );
}

function ExpenseCategoryRow({ budget }: { budget: BudgetSummary }) {
  return <div className="flex items-center gap-3 rounded-2xl border border-slate-100 p-3"><AppIcon name={budget.category.icon} color={budget.category.color} size="sm" /><p className="min-w-0 flex-1 truncate text-sm font-bold text-slate-900">{budget.category.name}</p><p className="text-sm font-extrabold tracking-[-0.03em] text-slate-900">{formatIdr(budget.spentAmount)}</p></div>;
}

function Metric({ label, value, tone }: { label: string; value: number; tone: "rose" | "emerald" }) {
  const styles = tone === "rose" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-800";
  return <div className={`rounded-2xl px-4 py-3 ${styles}`}><p className="text-[11px] font-bold opacity-70">{label}</p><p className="mt-1 break-words text-sm font-extrabold tabular-nums tracking-[-0.04em]">{formatIdr(value)}</p></div>;
}
