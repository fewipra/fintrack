"use client";

import Link from "next/link";
import { ArrowUpRight, CalendarDays, CarFront, ChartNoAxesCombined, FileDown, ShieldAlert, WalletCards } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { useMemo, useState } from "react";

import { WeeklyExpenses } from "./weekly-expenses";
import { useLocalDay } from "@/components/finance/use-local-day";
import { usePreferences } from "@/lib/preferences";
import { AppIcon } from "@/components/app/app-icon";
import { PageHeader } from "@/components/app/app-shell";
import { ContextTip } from "@/components/onboarding/product-tour";
import { formatIdr } from "@/lib/finance/format";
import { useFinance } from "@/lib/finance/store";
import type { PeriodSummary } from "@/lib/finance/types";

type InsightTab = "overview" | "cash-flow" | "assets";
const tabs: Array<{ id: InsightTab; label: string }> = [
  { id: "overview", label: "Overview" }, { id: "cash-flow", label: "Cash Flow" }, { id: "assets", label: "Assets" },
];

export function InsightsView() {
  const { data, transactions, getPeriodSummary } = useFinance();
  const [filter, setFilter] = useState("all");
  const [tab, setTab] = useState<InsightTab>("overview");
  const today = useLocalDay(data.referenceDate);
  const currentMonth = today.slice(0, 7);
  const { locale } = usePreferences();
  const monthOptions = useMemo(() => { const values = new Set(transactions.map((item) => item.date.slice(0, 7))); values.add(currentMonth); return [...values].sort().reverse(); }, [currentMonth, transactions]);
  const range = useMemo(() => filter === "all" ? { startDate: "0000-01-01", endDate: "9999-12-31", label: "All time" } : monthRange(filter, locale), [filter, locale]);
  const summary = getPeriodSummary(range);
  const chartData = [{ name: "Income", amount: summary.incomeTotal }, { name: "Spending", amount: summary.spendingTotal }];
  return <div className="mx-auto w-full max-w-5xl px-5 py-7 lg:px-10 lg:py-10">
    <PageHeader title="Insights" action={<Link href="/reports" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-700 px-3 text-sm font-extrabold text-white hover:bg-emerald-800"><FileDown size={17} />Reports</Link>} />
    <ContextTip tip="insights" title="Choose the period that answers your question">Use All time for your overall position, or select a month to compare that month’s income and spending.</ContextTip>
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-extrabold text-slate-900">Financial report</p><p className="mt-1 text-xs text-slate-400">{summary.range.label}</p></div><select value={filter} onChange={(event) => setFilter(event.target.value)} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700"><option value="all">All time</option>{monthOptions.map((month) => <option value={month} key={month}>{monthLabel(month, locale)}</option>)}</select></div>
    <section className="mt-5 rounded-[1.6rem] bg-emerald-950 p-5 text-white sm:p-6"><p className="text-xs font-bold text-emerald-200">Total Net Worth</p><p className="mt-1 break-words text-3xl font-extrabold tabular-nums tracking-[-0.06em] sm:text-4xl">{formatIdr(summary.netWorth)}</p><p className="mt-2 text-xs leading-5 text-emerald-100">Financial account balances and active personal assets, minus outstanding debt.</p></section>
    <section className="mt-3 grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-4"><CompactMetric label="Liquid assets" value={summary.liquidAssetTotal} tone="emerald" /><CompactMetric label="Non-liquid assets" value={summary.nonLiquidAssetTotal} tone="amber" /><CompactMetric label="Debt outstanding" value={summary.liabilityTotal} tone="rose" /><CompactMetric label="Period net change" value={summary.netChange} tone={summary.netChange >= 0 ? "emerald" : "rose"} /></section>
    <div className="mt-5 grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-100 p-1.5" role="tablist" aria-label="Insight report sections">{tabs.map((item) => <button key={item.id} id={`insights-tab-${item.id}`} role="tab" type="button" aria-selected={tab === item.id} aria-controls={`insights-panel-${item.id}`} onClick={() => setTab(item.id)} className={`min-h-11 rounded-xl px-2 text-xs font-extrabold transition ${tab === item.id ? "bg-white text-emerald-700 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>{item.label}</button>)}</div>
    {tab === "overview" && <OverviewPanel chartData={chartData} income={summary.incomeTotal} spending={summary.spendingTotal} />}
    {tab === "cash-flow" && <CashFlowPanel income={summary.incomeTotal} spending={summary.spendingTotal} debtPayments={summary.debtPayments} borrowingProceeds={summary.borrowingProceeds} investmentPurchases={summary.investmentPurchases} investmentProceeds={summary.investmentProceeds} expenses={summary.expenseByCategory}>
      <WeeklyExpenses key={filter} transactions={data.transactions} month={filter === "all" ? null : range} today={today} />
    </CashFlowPanel>}
    {tab === "assets" && <AssetsPanel liquidAssets={summary.liquidAssetTotal} nonLiquidAssets={summary.nonLiquidAssetTotal} physicalAssets={summary.physicalAssetTotal} debt={summary.liabilityTotal} />}
  </div>;
}

function OverviewPanel({ chartData, income, spending }: { chartData: Array<{ name: string; amount: number }>; income: number; spending: number }) {
  return <section id="insights-panel-overview" role="tabpanel" aria-labelledby="insights-tab-overview" className="mt-4 grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[1.05fr_0.95fr]">
    <section className="min-w-0 rounded-[1.55rem] border border-slate-100 bg-white p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-base font-extrabold">Income vs Spending</h2><p className="mt-1 text-xs leading-5 text-slate-400">Expenses, debt payments, and investment purchases are included in spending.</p></div><ChartNoAxesCombined size={19} className="text-emerald-700" /></div><div className="mt-5 flex min-w-0 items-center gap-5"><div className="h-32 w-32 shrink-0 sm:h-36 sm:w-36"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={chartData} dataKey="amount" innerRadius={40} outerRadius={59} paddingAngle={4} stroke="none"><Cell fill="#10b981" /><Cell fill="#fda4af" /></Pie></PieChart></ResponsiveContainer></div><div className="min-w-0 flex-1 space-y-4"><LegendDot label="Income" value={income} color="bg-emerald-500" /><LegendDot label="Spending" value={spending} color="bg-rose-300" /></div></div></section>
    <section className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3"><Shortcut href="/financial-plan" icon={CalendarDays} title="Financial Plan" detail="Forecast salary, bills, and debt payments." /><Shortcut href="/assets" icon={CarFront} title="Personal assets" detail="Manage value and liquidation estimates." /><Shortcut href="/exit-plan" icon={ShieldAlert} title="Exit Plan" detail="Review your job-exit position." /></section>
  </section>;
}

function CashFlowPanel({ income, spending, debtPayments, borrowingProceeds, investmentPurchases, investmentProceeds, expenses, children }: { children: React.ReactNode; income: number; spending: number; debtPayments: number; borrowingProceeds: number; investmentPurchases: number; investmentProceeds: number; expenses: PeriodSummary["expenseByCategory"] }) {
  return <section id="insights-panel-cash-flow" role="tabpanel" aria-labelledby="insights-tab-cash-flow" className="mt-4 grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[0.85fr_1.15fr]">
    <section className="rounded-[1.55rem] border border-slate-100 bg-white p-5"><h2 className="text-base font-extrabold">Cash flow summary</h2><div className="mt-4 divide-y divide-slate-100"><ReportRow label="Income" value={income} positive />{borrowingProceeds > 0 && <ReportRow label="Borrowing proceeds" value={borrowingProceeds} positive />}<ReportRow label="Total spending" value={spending} negative /><ReportRow label="Debt payments" value={debtPayments} negative /><ReportRow label="Investment purchases" value={investmentPurchases} negative />{investmentProceeds > 0 && <ReportRow label="Investment proceeds" value={investmentProceeds} positive />}</div></section>
    {children}
    <section className="lg:col-start-2 lg:row-start-1 lg:row-span-2 min-w-0 rounded-[1.55rem] border border-slate-100 bg-white p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-base font-extrabold">Expenses by category</h2><p className="mt-1 text-xs text-slate-400">Recorded expense transactions only.</p></div><span className="break-words text-sm font-extrabold tabular-nums text-slate-900">{formatIdr(expenses.reduce((sum, item) => sum + item.amount, 0))}</span></div><div className="mt-4 divide-y divide-slate-100">{expenses.length ? expenses.slice(0, 6).map((item) => <div key={item.category.id} className="flex min-w-0 items-center gap-3 py-3 first:pt-0 last:pb-0"><AppIcon name={item.category.icon} color={item.category.color} size="sm" /><span className="min-w-0 flex-1 break-words text-sm font-bold text-slate-800">{item.category.name}</span><span className="shrink-0 text-sm font-extrabold tabular-nums text-slate-900">{formatIdr(item.amount)}</span></div>) : <p className="rounded-2xl bg-slate-50 px-4 py-5 text-sm text-slate-500">No expenses in this period.</p>}</div></section>
  </section>;
}

function AssetsPanel({ liquidAssets, nonLiquidAssets, physicalAssets, debt }: { liquidAssets: number; nonLiquidAssets: number; physicalAssets: number; debt: number }) {
  return <section id="insights-panel-assets" role="tabpanel" aria-labelledby="insights-tab-assets" className="mt-4 grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[0.9fr_1.1fr]">
    <section className="rounded-[1.55rem] border border-slate-100 bg-white p-5"><h2 className="text-base font-extrabold">Asset position</h2><div className="mt-4 divide-y divide-slate-100"><ReportRow label="Liquid assets" value={liquidAssets} /><ReportRow label="Non-liquid assets" value={nonLiquidAssets} /><ReportRow label="Physical asset value" value={physicalAssets} /><ReportRow label="Debt outstanding" value={debt} negative /></div></section>
    <section className="rounded-[1.55rem] border border-emerald-100 bg-emerald-50 p-5"><div className="flex items-start justify-between gap-3"><div><h2 className="text-base font-extrabold text-emerald-950">Keep asset values current</h2><p className="mt-2 text-sm leading-6 text-emerald-900/75">Market values inform Total Net Worth. Liquidation estimates are only shown as separate potential coverage in Exit Plan.</p></div><WalletCards size={21} className="shrink-0 text-emerald-700" /></div><Link href="/assets" className="mt-5 inline-flex min-h-11 items-center gap-1 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-emerald-800">Open Personal Assets <ArrowUpRight size={17} /></Link></section>
  </section>;
}

function CompactMetric({ label, value, tone }: { label: string; value: number; tone: "emerald" | "rose" | "amber" }) { const text = tone === "emerald" ? "text-emerald-700" : tone === "rose" ? "text-rose-600" : "text-amber-700"; return <div className="min-w-0 rounded-2xl border border-slate-100 bg-white px-3 py-3 sm:px-4"><p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</p><p className={`mt-1 break-words text-sm font-extrabold tabular-nums tracking-[-0.04em] sm:text-base ${text}`}>{formatIdr(value)}</p></div>; }
function LegendDot({ label, value, color }: { label: string; value: number; color: string }) { return <div><p className="flex items-center gap-2 text-xs font-bold text-slate-500"><i className={`h-2.5 w-2.5 rounded-full ${color}`} />{label}</p><p className="mt-1 break-words text-sm font-extrabold tabular-nums text-slate-900">{formatIdr(value)}</p></div>; }
function Shortcut({ href, icon: Icon, title, detail }: { href: string; icon: typeof CarFront; title: string; detail: string }) { return <Link href={href} className="group min-w-0 rounded-[1.55rem] border border-slate-100 bg-white p-4 transition hover:border-emerald-200 hover:bg-emerald-50/30"><span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><Icon size={19} /></span><span className="mt-4 flex items-start justify-between gap-2"><span className="min-w-0"><span className="block text-sm font-extrabold text-slate-900">{title}</span><span className="mt-1 block break-words text-xs leading-5 text-slate-500">{detail}</span></span><ArrowUpRight size={17} className="shrink-0 text-slate-400 transition group-hover:text-emerald-700" /></span></Link>; }
function ReportRow({ label, value, positive = false, negative = false }: { label: string; value: number; positive?: boolean; negative?: boolean }) { return <div className="flex min-w-0 items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"><span className="min-w-0 text-sm font-bold text-slate-600">{label}</span><span className={`shrink-0 break-words text-sm font-extrabold tabular-nums ${positive ? "text-emerald-600" : negative ? "text-rose-600" : "text-slate-900"}`}>{positive ? "+" : negative ? "−" : ""}{formatIdr(value)}</span></div>; }
function monthRange(month: string, locale: string) { const [year, value] = month.split("-").map(Number); const end = new Date(Date.UTC(year, value, 0)).toISOString().slice(0, 10); return { startDate: `${month}-01`, endDate: end, label: monthLabel(month, locale) }; }
function monthLabel(month: string, locale: string) { const [year, value] = month.split("-").map(Number); return new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, value - 1, 1))); }
