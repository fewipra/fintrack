"use client";

import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Bell, Landmark, MoveHorizontal, Settings } from "lucide-react";
import { TransactionDescription } from "@/components/transactions/transaction-description";
import { BalanceAmount, BalanceToggle } from "@/components/finance/balance-visibility";
import { AppIcon } from "@/components/app/app-icon";
import { CycleNavigator, useCycleNavigation } from "@/components/finance/cycle-navigation";
import { getDailyExpenses, getPeriodSummary } from "@/lib/finance/calculations";
import { useFinance } from "@/lib/finance/store";
import type { Category, EnrichedTransaction } from "@/lib/finance/types";
import { useAuth } from "@/lib/auth";
import { AppearanceMenu } from "@/components/app/appearance-menu";

const actions = [
  { label: "Income", href: "/add?mode=income", icon: ArrowDownLeft, tone: "bg-emerald-100 text-emerald-700" },
  { label: "Expense", href: "/add", icon: ArrowUpRight, tone: "bg-rose-100 text-rose-600" },
  { label: "Transfer", href: "/add?mode=transfer", icon: MoveHorizontal, tone: "bg-sky-100 text-sky-700" },
  { label: "Pay Debt", href: "/add?mode=debt", icon: Landmark, tone: "bg-amber-100 text-amber-700" },
];

export function DashboardView() {
  const { user } = useAuth();
  const { data } = useFinance();
  const { today, range, previousRange, nextRange, goTo, hrefFor } = useCycleNavigation();
  const period = getPeriodSummary(data, range);
  const firstName = user?.name.split(" ")[0] || "Friend";
  return <div className="mx-auto w-full max-w-6xl px-5 py-5 lg:px-10 lg:py-8">
    <header className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-xs font-semibold text-slate-400">Good morning,</p><h1 className="mt-0.5 text-2xl font-extrabold tracking-[-0.05em] text-slate-950 sm:text-3xl">{firstName} <span aria-hidden="true">👋</span></h1><CycleNavigator range={range} previousRange={previousRange} nextRange={nextRange} onSelect={goTo} /></div><div className="flex shrink-0 items-center gap-1"><button type="button" className="rounded-xl p-2 text-slate-500 hover:bg-white" aria-label="Notifications"><Bell size={19} /></button><AppearanceMenu /><Link data-product-tour="settings" href="/settings" className="rounded-xl p-2 text-slate-500 hover:bg-white" aria-label="Settings"><Settings size={19} /></Link></div></header>
    <div className="mt-5 grid gap-4 lg:grid-cols-[1.1fr_0.9fr] lg:items-start"><div className="space-y-4"><MonthlySummary dailyExpenses={getDailyExpenses(data.transactions, today, range)} income={period.incomeTotal} spending={period.spendingTotal} borrowingProceeds={period.borrowingProceeds} investmentProceeds={period.investmentProceeds} savingsAllocation={period.savingsAllocationTotal} range={period.range.label} /><QuickActions /><ExpenseCategories items={period.expenseByCategory} activityHref={hrefFor("/activity")} /></div><div className="space-y-4"><DebtPreview total={period.debtPayments} activityHref={hrefFor("/activity")} /><RecentTransactions transactions={period.recentTransactions} activityHref={hrefFor("/activity")} /></div></div>
  </div>;
}

function MonthlySummary({ dailyExpenses, income, spending, borrowingProceeds, investmentProceeds, savingsAllocation, range }: {
  dailyExpenses: number | null; income: number; spending: number; borrowingProceeds: number; investmentProceeds: number; savingsAllocation: number; range: string;
}) {
  const remaining = income + borrowingProceeds - spending + investmentProceeds - savingsAllocation;
  const allocationHint = savingsAllocation > 0 ? "Transferred into Savings accounts" : savingsAllocation < 0 ? "Withdrawn from Savings accounts" : "No net Savings transfer";
  return <section data-product-tour="overview" className="rounded-[1.6rem] bg-emerald-950 p-5 text-white sm:p-6">
    <div className="flex items-start justify-between gap-4">
      <div><p className="text-xs font-bold text-emerald-200">Monthly overview</p><h2 className="mt-1 break-words text-lg font-extrabold tabular-nums tracking-[-0.04em]">Income &amp; spending</h2></div>
      <span className="rounded-full bg-white/10 px-3 py-1 text-[10px] font-bold text-emerald-100">{range}</span>
    </div>
    <div className="mt-7 grid grid-cols-1 gap-y-4 min-[390px]:grid-cols-2 min-[390px]:divide-x min-[390px]:divide-white/15">
      <Metric label="Income" value={income} /><Metric label="Total spending" value={spending} />
    </div>
    {investmentProceeds > 0 && <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-4"><span className="text-xs font-semibold text-emerald-100">Investment proceeds</span><span className="text-sm font-extrabold tabular-nums text-emerald-200">+<BalanceAmount value={investmentProceeds} /></span></div>}
    {borrowingProceeds > 0 && <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-4"><span className="text-xs font-semibold text-emerald-100">Borrowing proceeds</span><span className="text-sm font-extrabold tabular-nums text-emerald-200">+<BalanceAmount value={borrowingProceeds} /></span></div>}
    {dailyExpenses !== null && <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
      <span className="text-xs font-semibold text-emerald-100">Today&apos;s expenses</span>
      <span className="text-sm font-bold tabular-nums"><BalanceAmount value={dailyExpenses} /></span>
    </div>}
    <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-4">
      <span><span className="block text-xs font-semibold text-emerald-100">Savings allocation</span><span className="mt-1 block text-[11px] text-emerald-200/80">{allocationHint}</span></span>
      <span className="text-base font-extrabold text-white"><BalanceAmount value={savingsAllocation} /></span>
    </div>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-4">
      <span className="text-xs font-semibold text-emerald-100">Remaining after allocation</span>
      <div className="flex min-w-0 flex-wrap items-center gap-1"><span className="break-words text-base font-extrabold"><BalanceAmount value={Math.abs(remaining)} prefix={remaining < 0 ? "−" : ""} /></span><BalanceToggle /></div>
    </div>
  </section>;
}

function Metric({ label, value }: { label: string; value: number }) { return <div className="min-w-0 min-[390px]:first:pr-4 min-[390px]:last:pl-4"><p className="text-[11px] font-bold text-emerald-200/80">{label}</p><p className="mt-1 text-xl font-extrabold tracking-[-0.04em] text-white"><BalanceAmount value={value} /></p></div>; }
function QuickActions() { return <section data-product-tour="actions" className="rounded-[1.45rem] border border-slate-100 bg-white p-4"><p className="px-1 text-xs font-extrabold text-slate-500">Quick actions</p><div className="mt-3 grid grid-cols-4 gap-2">{actions.map(({ label, href, icon: Icon, tone }) => <Link href={href} key={label} className="flex flex-col items-center gap-2 rounded-2xl px-1 py-2 text-center hover:bg-slate-50"><span className={`grid h-10 w-10 place-items-center rounded-xl ${tone}`}><Icon size={18} /></span><span className="w-full truncate text-[10px] font-bold text-slate-600">{label}</span></Link>)}</div></section>; }
function ExpenseCategories({ items, activityHref }: { items: Array<{ category: Pick<Category, "id" | "name" | "icon" | "color">; amount: number }>; activityHref: string }) { return <section className="rounded-[1.45rem] border border-slate-100 bg-white p-5"><SectionTitle title="Expenses by category" action={<Link href={activityHref} className="text-xs font-bold text-emerald-700">View all</Link>} />{items.length ? <div className="mt-4 divide-y divide-slate-100">{items.slice(0, 5).map((item) => <div key={item.category.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"><AppIcon name={item.category.icon} color={item.category.color} size="sm" /><span className="min-w-0 flex-1 truncate text-sm font-bold text-slate-800">{item.category.name}</span><span className="text-sm font-extrabold text-slate-900"><BalanceAmount value={item.amount} /></span></div>)}</div> : <EmptyState text="No expense recorded in this period." link="Add expense" href="/add" />}</section>; }
function DebtPreview({ total, activityHref }: { total: number; activityHref: string }) { return <section className="rounded-[1.45rem] border border-slate-100 bg-white p-5"><SectionTitle title="Debt payments" action={<Link href={activityHref} className="text-xs font-bold text-emerald-700">View all</Link>} /><div className="mt-4 rounded-2xl bg-rose-50 p-4"><div className="flex items-start justify-between gap-3"><div><p className="text-sm font-extrabold text-slate-900">Payment this period</p><p className="mt-1 text-xs text-slate-500">Only actual debt payments are included.</p></div><Landmark size={18} className="text-rose-500" /></div><p className="mt-4 text-xl font-extrabold tabular-nums text-rose-600"><BalanceAmount value={total} /></p></div></section>; }
function RecentTransactions({ transactions, activityHref }: { transactions: EnrichedTransaction[]; activityHref: string }) { return <section className="rounded-[1.45rem] border border-slate-100 bg-white p-5"><SectionTitle title="Recent transactions" action={<Link href={activityHref} className="text-xs font-bold text-emerald-700">View all</Link>} />{transactions.length ? <div className="mt-4 divide-y divide-slate-100">{transactions.slice(0, 4).map((transaction) => <TransactionRow transaction={transaction} activityHref={activityHref} key={transaction.id} />)}</div> : <p className="mt-4 py-4 text-sm text-slate-400">No transactions yet.</p>}</section>; }
function TransactionRow({ transaction, activityHref }: { transaction: EnrichedTransaction; activityHref: string }) {
  const income = transaction.type === "income";
  const expense = transaction.type === "expense";
  return <Link href={activityHref} className="grid min-w-0 grid-cols-[2.25rem_minmax(0,1fr)] items-start gap-x-3 gap-y-1.5 py-3 first:pt-0 last:pb-0">
    <AppIcon name={transaction.category?.icon ?? "wallet"} color={transaction.category?.color ?? (income ? "emerald" : expense ? "rose" : "blue")} size="sm" />
    <TransactionDescription transaction={transaction} />
    <span className={`col-start-2 break-words text-sm font-extrabold tabular-nums ${income ? "text-emerald-600" : expense ? "text-rose-500" : "text-slate-700"}`}><BalanceAmount value={transaction.amount} prefix={income ? "+" : expense ? "−" : ""} /></span>
  </Link>;
}
function SectionTitle({ title, action }: { title: string; action?: React.ReactNode }) { return <div className="flex items-center justify-between gap-3"><h2 className="text-sm font-extrabold text-slate-900">{title}</h2>{action}</div>; }
function EmptyState({ text, link, href }: { text: string; link: string; href: string }) { return <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3"><p className="text-xs font-medium text-slate-500">{text}</p><Link href={href} className="shrink-0 text-xs font-extrabold text-emerald-700">{link}</Link></div>; }
