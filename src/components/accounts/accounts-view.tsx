"use client";

import { ArrowRight, ChevronDown, Landmark, WalletCards } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { BalanceAmount, BalanceToggle, BalanceVisibility } from "@/components/finance/balance-visibility";
import { AppIcon } from "@/components/app/app-icon";
import { PageHeader } from "@/components/app/app-shell";
import { debtTypeLabel } from "@/lib/finance/catalog";
import { formatShortDate } from "@/lib/finance/format";
import { useFinance } from "@/lib/finance/store";
import type { DebtType } from "@/lib/finance/types";

const debtTypes: DebtType[] = ["credit_card", "paylater", "personal_loan", "installment", "personal_debt"];

export function AccountsView() {
  const { accounts, dashboard, data } = useFinance();
  const [debtExpanded, setDebtExpanded] = useState(true);
  const [expandedTypes, setExpandedTypes] = useState<Record<string, boolean>>({});
  const assets = accounts.filter((account) => account.type === "asset" && !account.isGroup);
  const debtLeafAccounts = accounts.filter((account) => !account.isGroup && data.debts.some((debt) => debt.accountId === account.id));
  const liabilities = accounts.filter((account) => account.type === "liability" && !account.isGroup && !data.debts.some((debt) => debt.accountId === account.id));
  const debtParent = accounts.find((account) => account.isGroup && account.role === "debt_root");
  const debtGroups = debtTypes.map((type) => {
    const group = accounts.find((account) => account.isGroup && account.role === `debt_type_${type}`);
    const children = group ? accounts.filter((account) => account.parentAccountId === group.id && !account.isGroup) : debtLeafAccounts.filter((account) => data.debts.find((debt) => debt.accountId === account.id)?.type === type);
    return { id: group?.id ?? `virtual-${type}`, label: group?.name ?? debtTypeLabel(type), children };
  }).filter((group) => group.children.length > 0);
  const debtTotal = debtLeafAccounts.reduce((sum, account) => sum + Math.max(account.currentBalance, 0), 0);

  return (
    <BalanceVisibility><div className="mx-auto w-full max-w-5xl px-5 py-7 lg:px-10 lg:py-10">
      <PageHeader title="Accounts" />

      <section className="relative mt-6 overflow-hidden rounded-[1.7rem] bg-gradient-to-br from-emerald-500 via-emerald-600 to-emerald-800 px-6 py-6 text-white shadow-[0_18px_32px_-17px_rgba(4,120,87,0.65)]">
        <div className="absolute -right-7 -top-9 h-36 w-36 rounded-full border-[18px] border-emerald-300/20" />
        <div className="relative">
          <p className="text-xs font-semibold text-emerald-50/90">Total assets</p>
          <div className="mt-1 flex flex-wrap items-center gap-2"><p className="break-words text-3xl font-extrabold tracking-[-0.055em]"><BalanceAmount value={dashboard.assetTotal} /></p><BalanceToggle /></div>
          <p className="mt-3 text-xs font-medium text-emerald-50/90">Combined balance across all recorded asset accounts.</p>
        </div>
      </section>

      <section className="mt-4 grid grid-cols-2 gap-3 sm:max-w-md">
        <SummaryCard label="Net worth" value={dashboard.netWorth} accent="text-emerald-700" />
        <SummaryCard label="Liabilities" value={dashboard.liabilityTotal} accent="text-rose-600" />
      </section>

      <section className="mt-7 rounded-[1.55rem] border border-slate-100 bg-white p-5 shadow-[0_14px_35px_-28px_rgba(15,23,42,0.35)]">
        <div className="flex items-center justify-between">
          <div><h2 className="text-base font-extrabold tracking-[-0.03em]">Financial Accounts</h2><p className="mt-1 text-xs text-slate-400">Money and investments you own.</p></div>
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-emerald-50 text-emerald-700"><WalletCards size={19} /></span>
        </div>
        <div className="mt-5 space-y-3">
          {assets.map((account) => <AccountRow key={account.id} name={account.name} balance={account.currentBalance} icon={account.icon} color={account.color} />)}
        </div>
      </section>

      <section className="mt-6 rounded-[1.55rem] border border-slate-100 bg-white p-5 shadow-[0_14px_35px_-28px_rgba(15,23,42,0.35)]">
        <div className="flex items-center justify-between">
          <div><h2 className="text-base font-extrabold tracking-[-0.03em]">Liabilities</h2><p className="mt-1 text-xs text-slate-400">Liabilities are shown separately from assets.</p></div>
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-rose-50 text-rose-600"><Landmark size={19} /></span>
        </div>
        <div className="mt-5 space-y-3">
          {debtLeafAccounts.length > 0 && <div className="overflow-hidden rounded-2xl border border-rose-100 bg-rose-50/50"><button type="button" aria-expanded={debtExpanded} onClick={() => setDebtExpanded((value) => !value)} className="flex min-h-14 w-full items-center gap-3 px-3 text-left"><span className="grid h-9 w-9 place-items-center rounded-xl bg-rose-100 text-rose-700"><Landmark size={17} /></span><span className="min-w-0 flex-1"><span className="block text-sm font-extrabold text-slate-900">{debtParent?.name ?? "Debt"}</span><span className="mt-0.5 block text-[11px] font-medium text-slate-500">{debtLeafAccounts.length} debt sub-accounts</span></span><span className="text-sm font-extrabold text-rose-600"><BalanceAmount value={debtTotal} /></span><ChevronDown size={17} className={`shrink-0 text-rose-500 transition ${debtExpanded ? "rotate-180" : ""}`} /></button>{debtExpanded && <div className="space-y-2 border-t border-rose-100 bg-white p-2">{debtGroups.map((group) => { const expanded = expandedTypes[group.id] ?? true; const subtotal = group.children.reduce((sum, account) => sum + Math.max(account.currentBalance, 0), 0); return <div key={group.id} className="overflow-hidden rounded-xl border border-slate-100"><button type="button" aria-expanded={expanded} onClick={() => setExpandedTypes((current) => ({ ...current, [group.id]: !expanded }))} className="flex min-h-12 w-full items-center gap-3 bg-slate-50 px-3 text-left"><span className="ml-3 h-5 w-px bg-rose-200" /><span className="min-w-0 flex-1 text-sm font-bold text-slate-800">{group.label}</span><span className="text-xs font-extrabold text-rose-600"><BalanceAmount value={subtotal} /></span><ChevronDown size={16} className={`shrink-0 text-slate-400 transition ${expanded ? "rotate-180" : ""}`} /></button>{expanded && <div className="space-y-2 border-t border-slate-100 bg-white p-2 pl-6">{group.children.map((account) => { const debt = data.debts.find((item) => item.accountId === account.id); return <AccountRow key={account.id} name={debt?.providerName ?? account.name} balance={account.currentBalance} icon={account.icon} color={account.color} caption={debt ? account.currentBalance <= 0 ? "Paid off" : debt.dueDate ? `Next payment ${formatShortDate(debt.dueDate)}` : "No schedule set" : "Outstanding liability"} liability />; })}</div>}</div>; })}</div>}</div>}
          {liabilities.map((account) => {
            const debt = data.debts.find((item) => item.accountId === account.id);
            return <AccountRow key={account.id} name={debt?.providerName ?? account.name} balance={account.currentBalance} icon={account.icon} color={account.color} caption={debt ? account.currentBalance <= 0 ? "Paid off" : debt.dueDate ? `Next payment ${formatShortDate(debt.dueDate)}` : "No schedule set" : "Outstanding liability"} liability />;
          })}
        </div>
        <div className="mt-5 grid gap-2 sm:grid-cols-2"><Link href="/debts" className="flex items-center justify-between rounded-2xl bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700 transition hover:bg-rose-100">Manage debt <ArrowRight size={17} /></Link><Link href="/settings/categories" className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3 text-sm font-bold text-slate-700 transition hover:bg-emerald-50 hover:text-emerald-800">Manage categories <ArrowRight size={17} /></Link></div>
      </section>
    </div></BalanceVisibility>
  );
}

function SummaryCard({ label, value, accent }: { label: string; value: number; accent: string }) {
  return <div className="rounded-2xl border border-slate-100 bg-white px-4 py-4 shadow-[0_12px_25px_-22px_rgba(15,23,42,0.4)]"><p className="text-[11px] font-bold text-slate-400">{label}</p><p className={`mt-1 break-words text-base font-extrabold tabular-nums tracking-[-0.04em] ${accent}`}><BalanceAmount value={value} /></p></div>;
}

function AccountRow({ name, balance, icon, color, caption, liability = false }: { name: string; balance: number; icon: "landmark" | "wallet" | "car" | "chart" | "bank-card"; color: "emerald" | "violet" | "amber" | "blue" | "rose"; caption?: string; liability?: boolean }) {
  return <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-3 transition hover:bg-slate-50"><AppIcon name={icon} color={color} size="sm" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-slate-900">{name}</p>{caption && <p className="mt-0.5 text-[11px] font-medium text-slate-400">{caption}</p>}</div><p className={`text-sm font-extrabold tracking-[-0.03em] ${liability ? "text-rose-600" : "text-slate-900"}`}><BalanceAmount value={balance} /></p></div>;
}
