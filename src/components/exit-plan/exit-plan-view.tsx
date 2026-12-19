"use client";

import { ChevronRight, CircleAlert, PencilLine, RotateCcw, WalletCards } from "lucide-react";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/app/app-shell";
import { ResponsiveDialog, primaryButton } from "@/components/settings/settings-ui";
import { formatIdr } from "@/lib/finance/format";
import { useFinance } from "@/lib/finance/store";
import type { ContractExitPlanDraft, ContractExitProjectionCycle, ContractExitSavingOverrideDraft } from "@/lib/finance/types";

const digits = (value: string) => value.replace(/\D/g, "");
const formatInput = (value: string) => digits(value).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const money = (amount?: number) => amount ? formatInput(String(amount)) : "";

export function ExitPlanView() {
  const { data, contractExitProjection, saveContractExitPlan, setContractExitSavingOverride } = useFinance();
  const existing = data.contractExitPlan;
  const [contractEndDate, setContractEndDate] = useState(existing?.contractEndDate ?? "");
  const [expectedSalary, setExpectedSalary] = useState(money(existing?.expectedSalary));
  const [expectedSaving, setExpectedSaving] = useState(money(existing?.expectedSaving));
  const [bpjsOpeningBalance, setBpjsOpeningBalance] = useState(money(existing?.bpjsOpeningBalance));
  const [bpjsContribution, setBpjsContribution] = useState(money(existing?.bpjsContribution));
  const [saving, setSaving] = useState(false); const [error, setError] = useState("");
  const [detailCycleStart, setDetailCycleStart] = useState<string | null>(null);
  const detail = contractExitProjection.find((item) => item.cycleStartDate === detailCycleStart) ?? null;
  const readyForPlan = data.settings.cycleMode === "pay_cycle";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError("");
    try {
      const draft: ContractExitPlanDraft = { contractEndDate, expectedSalary: Number(digits(expectedSalary)), expectedSaving: Number(digits(expectedSaving)), bpjsOpeningBalance: Number(digits(bpjsOpeningBalance)), bpjsContribution: Number(digits(bpjsContribution)) };
      await saveContractExitPlan(draft);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save Contract Exit Plan."); }
    finally { setSaving(false); }
  }
  return <div className="mx-auto w-full max-w-5xl px-4 py-5 sm:px-6 lg:px-10 lg:py-8">
    <PageHeader title="Contract Exit Plan" />
    <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">A what-if plan for contract workers. It uses live Savings balances, planned debt payments, and one final salary for each possible exit cycle. It never posts a transaction.</p>
    {!readyForPlan ? <section className="mt-6 rounded-3xl border border-amber-100 bg-amber-50 p-5 dark:border-amber-800 dark:bg-amber-950/40"><div className="flex gap-3"><CircleAlert className="shrink-0 text-amber-700 dark:text-amber-300" /><div><h2 className="font-extrabold text-amber-950 dark:text-amber-50">Set a pay cycle first</h2><p className="mt-1 text-sm leading-6 text-amber-800 dark:text-amber-100">Contract Exit Plan follows your primary Financial Cycle, so it needs Pay cycle mode.</p><Link href="/settings/cycle" className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-extrabold text-amber-900 underline dark:text-amber-100">Set Financial Cycle <ChevronRight size={16} /></Link></div></div></section> : <>
      <form onSubmit={submit} className="mt-6 rounded-3xl border border-slate-100 bg-white p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-extrabold">Plan assumptions</h2><p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">Expected saving is the default for every Exit scenario. You can adjust it per cycle without changing this default. A real Salary transaction replaces the expected salary for that one cycle.</p></div><button disabled={saving} className={primaryButton}>{saving ? "Saving…" : "Save plan"}</button></div>
        <div className="mt-5 grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"><Field label="Contract end date"><input required type="date" value={contractEndDate} onChange={(event) => setContractEndDate(event.target.value)} /></Field><MoneyField label="Expected salary per cycle" value={expectedSalary} onChange={setExpectedSalary} /><MoneyField label="Expected saving per cycle" value={expectedSaving} onChange={setExpectedSaving} /><MoneyField label="BPJS TK starting fund" value={bpjsOpeningBalance} onChange={setBpjsOpeningBalance} /><MoneyField label="BPJS TK addition per cycle" value={bpjsContribution} onChange={setBpjsContribution} /></div>
        <p className="mt-4 rounded-2xl bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-600">Savings is automatic: only Financial Accounts placed in the <strong>Savings</strong> group are included. Cash & Daily, Investment, and Other are excluded.</p>
        {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{error}</p>}
      </form>
      {existing && <section className="mt-7"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-xl font-extrabold tracking-[-0.04em]">Exit scenarios</h2><p className="mt-1 text-sm text-slate-500">Tap a cycle to see the calculation. The contract date is rounded forward to its next pay-cycle start.</p></div><Link href="/debts" className="inline-flex min-h-11 items-center gap-1 text-sm font-bold text-emerald-700">Set debt payment plan <ChevronRight size={17} /></Link></div>
        <div className="mt-4 overflow-hidden rounded-3xl border border-slate-100 bg-white">{contractExitProjection.map((item) => <button key={item.cycleStartDate} type="button" onClick={() => setDetailCycleStart(item.cycleStartDate)} className="flex min-h-20 w-full min-w-0 items-center gap-3 border-b border-slate-100 px-4 py-3 text-left last:border-b-0 transition hover:bg-emerald-50/40 sm:px-5"><span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${item.status === "actual" ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}`}><WalletCards size={18} /></span><span className="min-w-0 flex-1"><span className="block text-sm font-extrabold text-slate-900">{item.label}</span><span className="mt-1 block text-xs text-slate-500">{item.status === "actual" ? "Current cycle · live Savings" : "Projected cycle"}</span><span className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-500"><span>Savings target</span><span>{formatIdr(item.savingTarget)}</span><span className={`rounded-full px-1.5 py-0.5 ${item.savingTargetSource === "override" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-500"}`}>{item.savingTargetSource === "override" ? "Adjusted" : "Default"}</span></span></span><span className="min-w-0 text-right"><span className="block text-[11px] font-bold uppercase tracking-wide text-slate-400">Exit balance</span><span className={`mt-1 block break-words text-base font-extrabold tabular-nums ${item.exitBalance >= 0 ? "text-emerald-700" : "text-rose-600"}`}>{formatIdr(item.exitBalance)}</span></span><ChevronRight className="shrink-0 text-slate-400" size={19} /></button>)}{contractExitProjection.length === 0 && <p className="p-5 text-sm text-slate-500">Save the plan to see your exit scenarios.</p>}</div>
      </section>}
    </>}
    {detail && existing && <ProjectionDetail item={detail} defaultSavingTarget={existing.expectedSaving} onClose={() => setDetailCycleStart(null)} onSaveSavingsTarget={setContractExitSavingOverride} />}
  </div>;
}

function ProjectionDetail({ item, defaultSavingTarget, onClose, onSaveSavingsTarget }: { item: ContractExitProjectionCycle; defaultSavingTarget: number; onClose: () => void; onSaveSavingsTarget: (draft: ContractExitSavingOverrideDraft) => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState(money(item.savingTarget));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function startEdit() {
    setAmount(money(item.savingTarget));
    setError("");
    setEditing(true);
  }

  async function saveTarget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;

    setSaving(true);
    setError("");

    try {
      await onSaveSavingsTarget({
        cycleStartDate: item.cycleStartDate,
        amount: Number(digits(amount)),
      });
      setEditing(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save Savings target.");
    } finally {
      setSaving(false);
    }
  }

  function cancelEdit() {
    setAmount(money(item.savingTarget));
    setError("");
    setEditing(false);
  }

  return <ResponsiveDialog
    title={`Exit scenario · ${item.label}`}
    onClose={onClose}
    onSubmit={saveTarget}
    pending={saving}
    footer={editing ? <>
      <button type="button" onClick={cancelEdit} className="min-h-11 rounded-xl px-4 text-sm font-bold text-slate-600">Cancel</button>
      <button type="submit" className={primaryButton}>Save target</button>
    </> : <button type="button" onClick={onClose} className={`${primaryButton} col-span-2`}>Done</button>}
  >
    <p className="text-sm leading-6 text-slate-500">If employment ends in this cycle, FinTrack counts one final salary and settles the remaining planned debt.</p>
    <div className="rounded-2xl bg-emerald-50 p-4 dark:bg-emerald-950/50">
      <p className="text-xs font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-100">Exit Balance</p>
      <p className={`mt-1 text-2xl font-extrabold tabular-nums ${item.exitBalance >= 0 ? "text-emerald-700" : "text-rose-600"}`}>{formatIdr(item.exitBalance)}</p>
    </div>
    <div className="divide-y divide-slate-100 rounded-2xl border border-slate-100 px-4">
      <Line label={`Salary (${item.salarySource})`} value={item.salary} />
      <div className="py-3 text-sm">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <span className="min-w-0 text-slate-600">Savings target</span>
          {editing ? <input
            aria-label="Savings target for this cycle"
            autoFocus
            inputMode="numeric"
            value={formatInput(amount)}
            onChange={(event) => setAmount(formatInput(event.target.value))}
            placeholder="0"
            className="min-h-11 w-40 max-w-full rounded-xl border border-emerald-300 bg-white px-3 text-right text-base font-extrabold tabular-nums text-slate-900 outline-none ring-0 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
          /> : <span className="flex shrink-0 items-center gap-1.5 font-extrabold tabular-nums text-slate-900">
            {formatIdr(item.savingTarget)}
            <button type="button" onClick={startEdit} className="grid h-9 w-9 place-items-center rounded-lg text-emerald-700 hover:bg-emerald-50" aria-label="Edit savings target">
              <PencilLine size={16} />
            </button>
          </span>}
        </div>
        <div className="mt-1.5 flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs leading-5 text-slate-500">
          <span className="min-w-0">Manual projection · default {formatIdr(defaultSavingTarget)}</span>
          {editing ? <button type="button" onClick={() => setAmount(money(defaultSavingTarget))} className="inline-flex min-h-9 shrink-0 items-center gap-1 font-extrabold text-emerald-700 hover:text-emerald-800">
            <RotateCcw size={14} />Use default
          </button> : <span className={`rounded-full px-2 py-0.5 font-bold ${item.savingTargetSource === "override" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-500"}`}>{item.savingTargetSource === "override" ? "Adjusted" : "Default"}</span>}
        </div>
        {error && <p role="alert" className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{error}</p>}
      </div>
      <Line label="Savings balance" value={item.savingsBalance} />
      <Line label="BPJS TK balance" value={item.bpjsBalance} />
      <Line label="Debt payment this cycle" value={-item.debtPayment} />
      <Line label="Debt outstanding after payment" value={-item.debtOutstanding} />
      <Line label="Spending allowance" value={item.spendingAllowance} />
    </div>
    {item.debtBreakdown.length > 0 && <section className="rounded-2xl border border-rose-100 bg-rose-50/50 p-4"><p className="text-xs font-bold uppercase tracking-wide text-rose-700">Debt breakdown after this cycle</p><div className="mt-2 divide-y divide-rose-100">{item.debtBreakdown.map((debt) => <div key={debt.debtId} className="flex min-w-0 items-center justify-between gap-3 py-2.5 text-sm"><span className="min-w-0 break-words font-semibold text-slate-700">{debt.name}</span><span className="shrink-0 text-right"><span className="block text-xs text-slate-500">Paid {formatIdr(debt.payment)}</span><span className="block font-extrabold tabular-nums text-rose-600">{formatIdr(debt.outstanding)}</span></span></div>)}</div></section>}
    <p className="text-xs leading-5 text-slate-500">Formula: Savings balance + BPJS TK + final salary − remaining debt.</p>
  </ResponsiveDialog>;
}
function Line({ label, value }: { label: string; value: number }) { return <div className="flex items-center justify-between gap-4 py-3 text-sm"><span className="text-slate-600">{label}</span><span className={`shrink-0 font-extrabold tabular-nums ${value < 0 ? "text-rose-600" : "text-slate-900"}`}>{formatIdr(value)}</span></div>; }
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="block min-w-0 text-sm font-bold text-slate-700">{label}<span className="mt-2 block [&_input]:min-h-11 [&_input]:w-full [&_input]:rounded-xl [&_input]:border [&_input]:border-slate-200 [&_input]:bg-white [&_input]:px-3 [&_input]:text-base">{children}</span></label>; }
function MoneyField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) { return <Field label={label}><input inputMode="numeric" value={formatInput(value)} onChange={(event) => onChange(formatInput(event.target.value))} placeholder="0" /></Field>; }
