"use client";

import { CalendarClock, ChevronDown, PencilLine, Plus, Trash2, WalletCards } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";

import { AppIcon } from "@/components/app/app-icon";
import { PageHeader } from "@/components/app/app-shell";
import { RupiahInput } from "@/components/transactions/rupiah-input";
import { useDebtPaymentAmount } from "@/components/debts/use-debt-payment-amount";
import { PaymentReceipt } from "@/components/debts/payment-receipt";
import { ContextTip } from "@/components/onboarding/product-tour";
import { debtTypeLabel } from "@/lib/finance/catalog";
import { formatIdr, formatShortDate, getToday } from "@/lib/finance/format";
import { getAccountBalances, getDebtGroupSummaries, getCycleForMonth, getFinancialPeriod, regularCycleStart, shiftCycleMonth, planStartMonth } from "@/lib/finance/calculations";
import { ResponsiveDialog, SettingsField as Field, primaryButton, secondaryButton, dangerButton } from "@/components/settings/settings-ui";
import { useFinance } from "@/lib/finance/store";
import type { AccountWithBalance, CreateDebtDraft, Debt, DebtGroupSummary, DebtPaymentDraft, DebtPaymentResult, DebtType } from "@/lib/finance/types";

const debtTypes: DebtType[] = ["credit_card", "paylater", "personal_loan", "installment", "personal_debt"];
const today = getToday;

export function DebtsView() {
  const { data, debtDashboard } = useFinance();
  const [creating, setCreating] = useState(false);
  const [editingDebt, setEditingDebt] = useState<Debt | null>(null);
  const [payingDebt, setPayingDebt] = useState<Debt | null>(null);
  const [planningDebt, setPlanningDebt] = useState<Debt | null>(null);
  const [deletingDebt, setDeletingDebt] = useState<Debt | null>(null);
  const balances = getAccountBalances(data);
  const grouped = useMemo(() => getDebtGroupSummaries(data), [data]);

  return <div className="mx-auto w-full max-w-5xl px-5 py-7 lg:px-10 lg:py-10">
    <PageHeader title="Debt" action={<button onClick={() => setCreating(true)} className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-700 px-3 text-sm font-extrabold text-white"><Plus size={18} />Add</button>} />
    <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">Each debt has its own balance, payment schedule, and history. Payments are posted as transfers—not duplicate expenses.</p>
    <ContextTip tip="debt" title="Keep debt separate from expenses">Create one bill or loan per provider. Pay it from an asset account so both the account balance and outstanding debt decrease together.</ContextTip>
    <section className="mt-6 rounded-[1.7rem] bg-gradient-to-br from-emerald-600 to-emerald-900 p-5 text-white shadow-[0_18px_32px_-17px_rgba(4,120,87,0.65)]"><div className="flex min-w-0 flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-bold text-emerald-100">TOTAL OUTSTANDING</p><p className="mt-1 break-words text-2xl font-extrabold tabular-nums tracking-[-0.055em]">{formatIdr(debtDashboard.totalOutstanding)}</p></div><span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold">{debtDashboard.activeDebtCount} active</span></div><div className="mt-5 h-2 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-emerald-300" style={{ width: `${debtDashboard.payoffProgress}%` }} /></div><div className="mt-2 flex justify-between text-xs font-semibold text-emerald-100"><span>Payoff progress</span><span>{debtDashboard.payoffProgress}%</span></div></section>
    <section className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4"><DebtMetric label="Monthly payment" value={formatIdr(debtDashboard.totalMonthlyPayment)} /><DebtMetric label="Paid this cycle" value={formatIdr(debtDashboard.paidThisCycle)} /><DebtMetric label="Next payment" value={debtDashboard.nextDebt?.debt.dueDate ? formatShortDate(debtDashboard.nextDebt.debt.dueDate) : "Not set"} /><DebtMetric label="Active debt" value={`${debtDashboard.activeDebtCount} bills`} /></section>
    {grouped.length === 0 ? <div className="mt-8 rounded-[1.7rem] border border-dashed border-emerald-200 bg-emerald-50/50 p-8 text-center"><span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-emerald-100 text-emerald-700"><WalletCards size={22} /></span><h2 className="mt-4 font-extrabold">No debt yet</h2><p className="mt-1 text-sm text-slate-500">Add your first bill or loan to start tracking its outstanding balance.</p><button onClick={() => setCreating(true)} className="mt-5 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white">Add debt</button></div> : <div className="mt-7 space-y-4">{grouped.map((group) => <DebtGroupSection key={group.type} group={group} balances={balances} onPay={setPayingDebt} onPlan={setPlanningDebt} onEdit={setEditingDebt} onDelete={setDeletingDebt} />)}</div>}
    {creating && <DebtEditor onClose={() => setCreating(false)} />}
    {editingDebt && <DebtEditor debt={editingDebt} onClose={() => setEditingDebt(null)} />}
    {payingDebt && <DebtPaymentEditor key={payingDebt.id} debt={payingDebt} onClose={() => setPayingDebt(null)} />}
    {planningDebt && <DebtPlanEditor debt={planningDebt} onClose={() => setPlanningDebt(null)} />}
    {deletingDebt && <DeleteDebtConfirm debt={deletingDebt} onClose={() => setDeletingDebt(null)} />}
  </div>;
}

function DebtGroupSection({ group, balances, onPay, onPlan, onEdit, onDelete }: { group: DebtGroupSummary; balances: AccountWithBalance[]; onPay: (debt: Debt) => void; onPlan: (debt: Debt) => void; onEdit: (debt: Debt) => void; onDelete: (debt: Debt) => void }) {
  const [expanded, setExpanded] = useState(false);
  const balancesByDebt = new Map(group.debts.map((debt) => [debt.id, balances.find((account) => account.id === debt.accountId)?.currentBalance ?? 0]));
  const activeCount = group.debts.filter((debt) => (balancesByDebt.get(debt.id) ?? 0) > 0).length;
  const nextPayment = group.debts.filter((debt) => (balancesByDebt.get(debt.id) ?? 0) > 0 && debt.dueDate).sort((left, right) => (left.dueDate ?? "").localeCompare(right.dueDate ?? ""))[0];

  return <section className="overflow-hidden rounded-[1.65rem] border border-rose-100 bg-white shadow-[0_16px_34px_-28px_rgba(15,23,42,0.38)]">
    <button type="button" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)} className="flex min-h-24 w-full min-w-0 items-center gap-3 bg-gradient-to-br from-rose-50/80 via-white to-white px-4 py-4 text-left transition hover:from-rose-100/70 sm:px-5">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-rose-100 text-rose-600"><WalletCards size={22} /></span>
      <span className="min-w-0 flex-1"><span className="block break-words text-base font-extrabold tracking-[-0.03em] text-slate-900">{debtTypeLabel(group.type)}</span><span className="mt-1 block text-xs font-semibold leading-5 text-slate-500">{group.debtCount} {group.debtCount === 1 ? "bill" : "bills"} · {activeCount} active{nextPayment?.dueDate ? ` · Next ${formatShortDate(nextPayment.dueDate)}` : ""}</span></span>
      <span className="shrink-0 text-right"><span className="block text-[10px] font-bold uppercase tracking-[0.08em] text-slate-400">Outstanding</span><span className="mt-1 block text-base font-extrabold tabular-nums tracking-[-0.04em] text-rose-600">{formatIdr(Math.max(0, group.totalOutstanding))}</span></span>
      <ChevronDown size={19} className={`shrink-0 text-slate-400 transition ${expanded ? "rotate-180" : ""}`} />
    </button>
    {expanded && <div className="border-t border-rose-100 bg-slate-50/70 p-3 sm:p-4"><div className="space-y-3">{group.debts.map((debt) => <DebtRow key={debt.id} debt={debt} balance={balancesByDebt.get(debt.id) ?? 0} onPay={() => onPay(debt)} onPlan={() => onPlan(debt)} onEdit={() => onEdit(debt)} onDelete={() => onDelete(debt)} />)}</div></div>}
  </section>;
}

function DebtRow({ debt, balance, onPay, onPlan, onEdit, onDelete }: { debt: Debt; balance: number; onPay: () => void; onPlan: () => void; onEdit: () => void; onDelete: () => void }) {
  const { accounts } = useFinance();
  const account = accounts.find((item) => item.id === debt.accountId);
  return <article className="min-w-0 rounded-2xl border border-slate-100 bg-white p-4 shadow-[0_10px_22px_-20px_rgba(15,23,42,0.45)]"><div className="flex min-w-0 items-center gap-3"><AppIcon name={account?.icon ?? "bank-card"} color={account?.color ?? "rose"} size="sm" /><span className="min-w-0 flex-1"><span className="block break-words text-base font-extrabold text-slate-900">{debt.providerName}</span><span className="mt-1 block break-words text-xs leading-5 text-slate-500">{balance <= 0 ? "Paid off" : debt.dueDate ? `Next payment ${formatShortDate(debt.dueDate)}` : "No schedule set"}{debt.monthlyPayment ? ` · Monthly ${formatIdr(debt.monthlyPayment)}` : ""}</span></span><span className="shrink-0 text-right"><span className={`block text-base font-extrabold tabular-nums tracking-[-0.04em] ${balance <= 0 ? "text-emerald-700" : "text-rose-600"}`}>{formatIdr(balance)}</span><span className="mt-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400">{balance <= 0 ? "Paid off" : "Outstanding"}</span></span></div><div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3"><button type="button" onClick={onPlan} disabled={balance <= 0} className="inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-xl bg-slate-100 px-3 text-sm font-bold text-slate-700 disabled:opacity-40"><CalendarClock size={16} />Plan</button><button type="button" onClick={onPay} disabled={balance <= 0} className="min-h-11 flex-1 rounded-xl bg-emerald-700 px-3 text-sm font-extrabold text-white disabled:cursor-not-allowed disabled:bg-slate-200">Pay</button><button type="button" onClick={onEdit} className="grid h-11 w-11 place-items-center rounded-xl bg-slate-100 text-slate-500 transition hover:text-emerald-700" aria-label={`Edit ${debt.providerName}`}><PencilLine size={17} /></button><button type="button" onClick={onDelete} className="grid h-11 w-11 place-items-center rounded-xl bg-rose-50 text-rose-500 transition hover:bg-rose-100 hover:text-rose-600" aria-label={`Delete ${debt.providerName}`}><Trash2 size={17} /></button></div></article>;
}

function DebtPlanEditor({ debt, onClose }: { debt: Debt; onClose: () => void }) {
  const { data, accounts, saveDebtPaymentPlan } = useFinance();
  const balance = Math.max(0, accounts.find((account) => account.id === debt.accountId)?.currentBalance ?? 0);
  const activeMonth = getFinancialPeriod(data.settings, data.referenceDate).month;
  const planMonth = data.financialPlan ? planStartMonth(data.settings, data.financialPlan.startCycleDate) : activeMonth;
  const firstMonth = activeMonth > planMonth ? activeMonth : planMonth;
  const [index, setIndex] = useState(0);
  const month = shiftCycleMonth(firstMonth, index);
  const cycle = getCycleForMonth(data.settings, month);
  const storageKey = regularCycleStart(data.settings, month);
  const firstPlan = data.debtPaymentPlans?.find((item) => item.debtId === debt.id && item.cycleStartDate === regularCycleStart(data.settings,firstMonth));
  const [amount, setAmount] = useState(String(firstPlan?.amount ?? debt.monthlyPayment ?? ""));
  const [remaining, setRemaining] = useState(balance);
  const [saving, setSaving] = useState(false); const [error, setError] = useState("");
  if (!data.financialPlan) return <ResponsiveDialog title="Payment plan" onClose={onClose} footer={<button type="button" onClick={onClose} className={`${primaryButton} col-span-2`}>Done</button>}><p className="text-sm leading-6 text-slate-600">Set up Financial Plan first. Its pay-cycle timeline is shared by Debt and Contract Exit Plan.</p><Link href="/financial-plan" className="mt-3 inline-flex min-h-11 items-center text-sm font-extrabold text-emerald-700 underline">Set up Financial Plan</Link></ResponsiveDialog>;
  if (data.settings.cycleMode !== "pay_cycle") return <ResponsiveDialog title={`Plan ${debt.providerName}`} onClose={onClose} footer={<button type="button" onClick={onClose} className={`${primaryButton} col-span-2`}>Done</button>}><p className="text-sm leading-6 text-slate-600">Financial Plan follows your pay date so it can create a forecast for every upcoming salary cycle.</p></ResponsiveDialog>;
  async function submit(event: FormEvent) {
    event.preventDefault(); const planned = Number(amount || 0);
    if (!Number.isInteger(planned) || planned < 0) { setError("Enter a whole-rupiah payment amount."); return; }
    if (planned > remaining) { setError("This payment cannot exceed the remaining debt."); return; }
    setSaving(true); setError("");
    try {
      await saveDebtPaymentPlan({ debtId: debt.id, cycleStartDate: storageKey, amount: planned });
      const nextRemaining = remaining - planned;
      if (nextRemaining === 0) { onClose(); return; }
      const nextIndex = index + 1;
      const existing = data.debtPaymentPlans?.find((item) => item.debtId === debt.id && item.cycleStartDate === regularCycleStart(data.settings, shiftCycleMonth(month, 1)));
      setRemaining(nextRemaining); setIndex(nextIndex); setAmount(String(Math.min(existing?.amount ?? debt.monthlyPayment ?? 0, nextRemaining)));
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save payment plan."); }
    finally { setSaving(false); }
  }
  const isLast = Number(amount) === remaining;
  return <ResponsiveDialog pending={saving} title={`Plan ${debt.providerName}`} onClose={onClose} onSubmit={submit} footer={<><button type="button" onClick={onClose} className={secondaryButton}>Cancel</button><button type="submit" className={primaryButton}>{isLast ? "Save plan" : "Save & next"}</button></>}><div className="rounded-2xl bg-emerald-50 p-4"><p className="text-xs font-bold uppercase tracking-wide text-emerald-800">Cycle {index + 1}</p><p className="mt-1 font-extrabold text-emerald-950">{cycle.label}</p><p className="mt-2 text-sm text-emerald-800">Remaining before this payment: <strong>{formatIdr(remaining)}</strong></p></div><p className="text-sm leading-6 text-slate-500">Enter the expected payment for this cycle. FinTrack continues one cycle at a time and stops as soon as the debt reaches Rp0. A real payment replaces this estimate for its own cycle.</p><Field label="Expected debt payment"><input required type="number" min="0" max={remaining} step="1" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0" /></Field>{error && <p role="alert" className="text-sm font-bold text-rose-600">{error}</p>}</ResponsiveDialog>;
}

function DebtEditor({ debt, onClose }: { debt?: Debt; onClose: () => void }) {
  const { createDebt, updateDebt, accounts } = useFinance();
  const account = debt ? accounts.find((item) => item.id === debt.accountId) : undefined;
  const [type, setType] = useState<DebtType>(debt?.type ?? "credit_card");
  const [providerName, setProviderName] = useState(debt?.providerName ?? "");
  const [openingBalance, setOpeningBalance] = useState(account ? String(account.openingBalance) : "");
  const [dueDate, setDueDate] = useState(debt?.dueDate ?? "");
  const [monthlyPayment, setMonthlyPayment] = useState(debt?.monthlyPayment ? String(debt.monthlyPayment) : "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); if (saving) return; setSaving(true); setError("");
    try {
      const draft: CreateDebtDraft = { type, providerName, openingBalance: Number(openingBalance || 0), dueDate: dueDate || undefined, monthlyPayment: monthlyPayment ? Number(monthlyPayment) : undefined };
      if (debt) await updateDebt(debt.id, draft); else await createDebt(draft);
      onClose();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Debt could not be saved."); }
    finally { setSaving(false); }
  }
  return <ResponsiveDialog pending={saving} title={debt ? "Edit debt" : "Add debt"} onClose={onClose} onSubmit={submit} footer={<><button type="button" onClick={onClose} className={secondaryButton}>Cancel</button><button type="submit" className={primaryButton}>Save debt</button></>}>
    <Field label="Type"><select value={type} onChange={(event) => setType(event.target.value as DebtType)}>{debtTypes.map((item) => <option key={item} value={item}>{debtTypeLabel(item)}</option>)}</select></Field>
    <Field label="Bill or provider name"><input required value={providerName} onChange={(event) => setProviderName(event.target.value)} placeholder="Example: BCA Credit Card" /></Field>
    <Field label="Opening balance"><input required type="number" min="0" step="1" value={openingBalance} onChange={(event) => setOpeningBalance(event.target.value)} placeholder="0" /></Field>
    <Field label="Next payment date (optional)"><input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></Field>
    <Field label="Monthly payment (optional)"><input type="number" min="0" step="1" value={monthlyPayment} onChange={(event) => setMonthlyPayment(event.target.value)} placeholder="0" /></Field>
    {error && <p role="alert" className="text-sm font-bold text-rose-600">{error}</p>}
  </ResponsiveDialog>;
}

function DeleteDebtConfirm({ debt, onClose }: { debt: Debt; onClose: () => void }) {
  const { data, deleteDebt } = useFinance();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const hasHistory = data.transactions.some((transaction) => transaction.debtId === debt.id);
  async function remove() {
    if (saving || hasHistory) return; setSaving(true);
    try { await deleteDebt(debt.id); onClose(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Debt could not be deleted."); }
    finally { setSaving(false); }
  }
  return <ResponsiveDialog pending={saving} title="Delete debt?" onClose={onClose} footer={<><button type="button" onClick={onClose} className={secondaryButton}>Cancel</button><button type="button" disabled={hasHistory} onClick={remove} className={dangerButton}>Delete debt</button></>}>
    <p className="break-words text-sm leading-6 text-slate-500">{hasHistory ? "This debt has transaction history and cannot be deleted. You can still edit its details." : "Delete "+debt.providerName+"? The linked liability account will also be removed."}</p>
    {error && <p role="alert" className="text-sm font-bold text-rose-600">{error}</p>}
  </ResponsiveDialog>;
}

function DebtPaymentEditor({ debt, onClose }: { debt: Debt; onClose: () => void }) {
  const { data, accounts, payDebt } = useFinance();
  const assets = accounts.filter((account) => account.type === "asset");
  const [fromAccountId, setFromAccountId] = useState(assets[0]?.id ?? "");
  const [date, setDate] = useState(today);
  const outstanding = accounts.find(account => account.id === debt.accountId)?.currentBalance ?? 0;
  const payment = useDebtPaymentAmount(data, debt.id, date, outstanding);
  const canPay = Boolean(fromAccountId && payment.valid);
  const [note, setNote] = useState(""); const [error, setError] = useState("");
  const [result, setResult] = useState<DebtPaymentResult | null>(null);
  const [saving, setSaving] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); if (saving || result || !canPay) return; setSaving(true); setError("");
    try { const draft: DebtPaymentDraft = { debtId: debt.id, fromAccountId, amount: payment.amount, date, note }; setResult(await payDebt(draft)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Payment could not be saved."); }
    finally { setSaving(false); }
  }
  return <ResponsiveDialog pending={saving} title={result ? "Debt payment" : "Pay "+debt.providerName} onClose={onClose} onSubmit={submit} footer={result ? <><span /><button type="button" onClick={onClose} className={primaryButton}>Done</button></> : <><button type="button" onClick={onClose} className={secondaryButton}>Cancel</button><button type="submit" disabled={!canPay} className={`${primaryButton} disabled:opacity-50`}>Pay debt</button></>}>
    {result ? <PaymentReceipt result={result} /> : <>
      <Field label="From account"><select value={fromAccountId} onChange={(event) => setFromAccountId(event.target.value)}>{assets.map((account) => <option value={account.id} key={account.id}>{account.name} · {formatIdr(account.currentBalance)}</option>)}</select></Field>
      <Field label="Amount"><RupiahInput required value={payment.value} onChange={payment.setOverride} /></Field>
      <Field label="Date"><input required type="date" value={date} onChange={(event) => setDate(event.target.value)} /></Field>
      <Field label="Description (optional)"><textarea className="w-full min-w-0 resize-y rounded-xl border border-slate-200 bg-white px-3 py-3 text-base" rows={3} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Example: November loan installment" /></Field>
      {error && <p role="alert" className="text-sm font-bold text-rose-600">{error}</p>}
    </>}
  </ResponsiveDialog>;
}

function DebtMetric({ label, value }: { label: string; value: string }) { return <div className="rounded-2xl border border-slate-100 bg-white p-4"><p className="text-[11px] font-bold text-slate-400">{label}</p><p className="mt-1 break-words text-sm font-extrabold tabular-nums text-slate-800">{value}</p></div>; }
