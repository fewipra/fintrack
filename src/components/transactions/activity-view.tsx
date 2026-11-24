"use client";

import Link from "next/link";
import { MoreHorizontal, PencilLine, Plus, Search, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { AppIcon } from "@/components/app/app-icon";
import { CycleNavigator, useCycleNavigation } from "@/components/finance/cycle-navigation";
import { ResponsiveDialog, dangerButton, secondaryButton } from "@/components/settings/settings-ui";
import { getPeriodTransactions } from "@/lib/finance/calculations";
import { getTransactionKind, getTransactionTitle as getTitle } from "@/lib/finance/transaction-labels";
import { formatIdr, formatShortDate } from "@/lib/finance/format";
import { useFinance } from "@/lib/finance/store";
import type { EnrichedTransaction, TransactionType } from "@/lib/finance/types";

const filters: Array<{ label: string; value: "all" | TransactionType }> = [
  { label: "All", value: "all" }, { label: "Income", value: "income" }, { label: "Expense", value: "expense" }, { label: "Transfer", value: "transfer" }, { label: "Investment", value: "investment" },
];

export function ActivityView() {
  const { data, deleteTransaction } = useFinance();
  const { range, previousRange, nextRange, goTo } = useCycleNavigation();
  const [filter, setFilter] = useState<"all" | TransactionType>("all");
  const [categoryId, setCategoryId] = useState("all");
  const [query, setQuery] = useState("");
  const [removing, setRemoving] = useState<EnrichedTransaction | null>(null);
  const [openActionMenuId, setOpenActionMenuId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!openActionMenuId) return;
    const closeOnOutsidePress = (event: PointerEvent) => {
      if (event.target instanceof Element && !event.target.closest("[data-activity-action-menu]")) setOpenActionMenuId(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenActionMenuId(null);
    };
    document.addEventListener("pointerdown", closeOnOutsidePress);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePress);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [openActionMenuId]);
  const periodTransactions = useMemo(() => getPeriodTransactions(data, range), [data, range]);
  const filtered = useMemo(() => periodTransactions.filter((transaction) => {
    const matchesType = filter === "all" || (filter === "transfer" ? transaction.type === "transfer" && !transaction.debtId : transaction.type === filter);
    const matchesCategory = categoryId === "all" || (categoryId === "debt-payment" ? transaction.type === "transfer" && Boolean(transaction.debtId) : transaction.categoryId === categoryId);
    const searchTarget = `${transaction.category?.name ?? ""} ${transaction.note ?? ""} ${transaction.accountLabel}`.toLowerCase();
    return matchesType && matchesCategory && searchTarget.includes(query.trim().toLowerCase());
  }), [categoryId, filter, periodTransactions, query]);
  const groups = useMemo(() => filtered.reduce<Record<string, EnrichedTransaction[]>>((all, transaction) => { const week = getWeekStart(transaction.date); return { ...all, [week]: [...(all[week] ?? []), transaction] }; }, {}), [filtered]);
  const sortedGroups = useMemo(() => Object.entries(groups).sort(([a], [b]) => b.localeCompare(a)), [groups]);

  async function remove() {
    if (!removing || saving) return;
    setSaving(true);
    try { await deleteTransaction(removing.id); setRemoving(null); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not delete transaction."); }
    finally { setSaving(false); }
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-7 lg:px-10 lg:py-10">
      <header className="flex items-start justify-between gap-3"><div><h1 className="text-3xl font-extrabold tracking-[-0.055em]">Activity</h1><CycleNavigator label={range.label} previousRange={previousRange} nextRange={nextRange} onSelect={goTo} /></div><Link href="/add" className="hidden h-10 w-10 place-items-center rounded-2xl bg-emerald-700 text-white shadow-[0_10px_20px_-12px_rgba(4,120,87,0.75)] lg:grid" aria-label="Add transaction"><Plus size={21} /></Link></header>
      <label className="relative mt-6 block"><Search className="absolute left-3 top-3 text-slate-400" size={19} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search transactions" className="h-11 w-full rounded-2xl border border-slate-100 bg-white pl-10 pr-3 text-sm font-medium outline-none shadow-[0_8px_20px_-16px_rgba(15,23,42,0.45)] placeholder:text-slate-400 focus:border-emerald-400" /></label>
      <div className="mt-5 -mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">{filters.map((item) => <button type="button" key={item.value} onClick={() => setFilter(item.value)} className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${filter === item.value ? "bg-emerald-600 text-white" : "bg-white text-slate-500 shadow-[0_8px_20px_-16px_rgba(15,23,42,0.45)]"}`}>{item.label}</button>)}</div>
      <div className="mt-2 -mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]"><button type="button" onClick={() => setCategoryId("all")} className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-bold transition ${categoryId === "all" ? "bg-slate-800 text-white" : "bg-white text-slate-500 shadow-[0_8px_20px_-16px_rgba(15,23,42,0.45)]"}`}>All categories</button><button type="button" onClick={() => setCategoryId("debt-payment")} className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-bold transition ${categoryId === "debt-payment" ? "bg-amber-500 text-white" : "bg-white text-slate-500 shadow-[0_8px_20px_-16px_rgba(15,23,42,0.45)]"}`}>Debt</button>{data.categories.map((category) => <button type="button" key={category.id} onClick={() => setCategoryId(category.id)} className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-bold transition ${categoryId === category.id ? "bg-emerald-600 text-white" : "bg-white text-slate-500 shadow-[0_8px_20px_-16px_rgba(15,23,42,0.45)]"}`}>{category.name}</button>)}</div>
      <div className="mt-7 space-y-7">{sortedGroups.map(([week, items]) => <section key={week}><h2 className="mb-3 text-xs font-extrabold tracking-[0.09em] text-slate-400">{formatWeekRange(week).toUpperCase()}</h2><div className="overflow-hidden rounded-[1.6rem] border border-slate-100 bg-white shadow-[0_14px_35px_-28px_rgba(15,23,42,0.35)]">{items.sort((a, b) => b.date.localeCompare(a.date)).map((transaction, index) => <TransactionRow key={transaction.id} transaction={transaction} border={index > 0} menuOpen={openActionMenuId === transaction.id} onMenuOpenChange={(isOpen) => setOpenActionMenuId(isOpen ? transaction.id : null)} onDelete={() => { setOpenActionMenuId(null); setRemoving(transaction); setError(""); }} />)}</div></section>)}{filtered.length === 0 && <div className="rounded-[1.6rem] bg-white px-6 py-12 text-center shadow-[0_14px_35px_-28px_rgba(15,23,42,0.35)]"><p className="font-extrabold">No transactions found.</p><p className="mt-2 text-sm text-slate-500">Try changing the filter or search term.</p></div>}</div>
      {removing && <ResponsiveDialog pending={saving} title="Delete transaction?" onClose={() => setRemoving(null)} footer={<><button type="button" onClick={() => setRemoving(null)} className={secondaryButton}>Cancel</button><button type="button" onClick={remove} className={dangerButton}>Delete</button></>}><p className="text-sm leading-6 text-slate-600">Delete {getTitle(removing)}? Its effects on account balances and debt will be removed.</p>{error && <p role="alert" className="text-sm text-rose-600">{error}</p>}</ResponsiveDialog>}
    </div>
  );
}

function TransactionRow({ transaction, border, menuOpen, onMenuOpenChange, onDelete }: { transaction: EnrichedTransaction; border: boolean; menuOpen: boolean; onMenuOpenChange: (isOpen: boolean) => void; onDelete: () => void }) {
  const isIncome = transaction.type === "income";
  const isExpense = transaction.type === "expense";
  const label = getTitle(transaction);
  const kind = getTransactionKind(transaction);
  const context = [transaction.category?.name, kind].filter((value, index, values) => value && value !== label && values.indexOf(value) === index).join(" · ");
  const amountClass = isIncome ? "text-emerald-600" : isExpense ? "text-rose-500" : "text-slate-700";
  return <div className={`group flex min-w-0 items-start gap-3 p-4 ${border ? "border-t border-slate-100" : ""}`}>
    <span className="shrink-0"><AppIcon name={transaction.category?.icon ?? "wallet"} color={transaction.category?.color ?? (isIncome ? "emerald" : isExpense ? "rose" : "blue")} size="sm" /></span>
    <div className="min-w-0 flex-1">
      <p className="break-words text-sm font-bold leading-5 text-slate-800">{label}</p>
      <div className="mt-1 flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
        {context && <span className="text-xs font-medium text-slate-500">{context}</span>}
        <span className={`text-xs font-extrabold tabular-nums ${amountClass}`}>{isIncome ? "+" : isExpense ? "−" : ""}{formatIdr(transaction.amount)}</span>
      </div>
      <p className="mt-1 break-words text-[11px] leading-4 text-slate-400">{transaction.accountLabel} · {formatShortDate(transaction.date)}</p>
    </div>
    <div data-activity-action-menu className="relative shrink-0 lg:hidden">
      <button type="button" onClick={() => onMenuOpenChange(!menuOpen)} className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700" aria-label={`Actions for ${label}`} aria-expanded={menuOpen}>
        <MoreHorizontal size={18} />
      </button>
      {menuOpen && <div className="absolute right-0 top-10 z-20 w-32 overflow-hidden rounded-xl border border-slate-100 bg-white py-1 shadow-[0_16px_30px_-14px_rgba(15,23,42,0.35)]">
        <Link href={`/add?edit=${transaction.id}`} className="flex min-h-10 items-center gap-2 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"><PencilLine size={15} />Edit</Link>
        <button type="button" onClick={onDelete} className="flex min-h-10 w-full items-center gap-2 px-3 text-left text-sm font-semibold text-rose-600 hover:bg-rose-50"><Trash2 size={15} />Delete</button>
      </div>}
    </div>
    <div className="hidden shrink-0 items-center justify-end gap-0.5 lg:flex">
      <Link href={`/add?edit=${transaction.id}`} className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-emerald-50 hover:text-emerald-700 focus-visible:bg-emerald-50 focus-visible:text-emerald-700" aria-label={`Edit ${label}`} title="Edit"><PencilLine size={15} /></Link>
      <button type="button" onClick={onDelete} className="grid h-8 w-8 place-items-center rounded-lg text-rose-400 transition hover:bg-rose-50 hover:text-rose-600 focus-visible:bg-rose-50 focus-visible:text-rose-600" aria-label={`Delete ${label}`} title="Delete"><Trash2 size={15} /></button>
    </div>
  </div>;
}

function getWeekStart(date: string) {
  const value = new Date(`${date}T00:00:00Z`);
  const day = value.getUTCDay();
  value.setUTCDate(value.getUTCDate() - ((day + 6) % 7));
  return value.toISOString().slice(0, 10);
}

function formatWeekRange(start: string) {
  const from = new Date(`${start}T00:00:00Z`);
  const to = new Date(from);
  to.setUTCDate(to.getUTCDate() + 6);
  const month = new Intl.DateTimeFormat(typeof document !== "undefined" && document.documentElement.lang === "id" ? "id-ID" : "en-US", { month: "short" });
  const year = to.getUTCFullYear();
  const left = `${month.format(from)} ${from.getUTCDate()}`;
  const right = `${month.format(to)} ${to.getUTCDate()}, ${year}`;
  return `${left}–${right}`;
}
