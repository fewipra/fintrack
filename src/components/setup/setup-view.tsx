"use client";

import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AccountsSettingsView } from "@/components/settings/accounts-settings-view";
import { AssetsView } from "@/components/assets/assets-view";
import { CategoriesView } from "@/components/categories/categories-view";
import { SettingsField, primaryButton, secondaryButton } from "@/components/settings/settings-ui";
import { useAuth } from "@/lib/auth";
import { getFinancialPeriod } from "@/lib/finance/calculations";
import { useFinance } from "@/lib/finance/store";
import type { FinancialCycleMode, OnboardingState } from "@/lib/finance/types";
import { formatIdr } from "@/lib/finance/format";

const titles = ["Financial cycle", "Your accounts", "Categories & mapping", "Personal assets", "Ready to begin"];
export function SetupView() {
  const router = useRouter();
  const { user } = useAuth();
  const { data, accounts, updateFinanceSettings, saveOnboardingStep, completeOnboarding } = useFinance();
  const step = user?.onboarding.step ?? 1;
  const [mode, setMode] = useState<FinancialCycleMode>(data.settings.cycleMode);
  const [payday, setPayday] = useState(String(data.settings.payday ?? 25));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const preview = getFinancialPeriod({ ...data.settings, cycleMode: mode, payday: Number(payday) || 25, cycleStarts: Number(payday) === data.settings.payday ? data.settings.cycleStarts : undefined }, data.referenceDate);
  async function navigate(next: number) {
    if (saving) return; setSaving(true); setError("");
    try {
      if (next > step && step === 1) {
        if (mode === "pay_cycle" && (!Number.isInteger(Number(payday)) || Number(payday)<1 || Number(payday)>28)) throw new Error("Choose a payday from 1 to 28.");
        await updateFinanceSettings({ cycleMode: mode, payday: mode === "pay_cycle" ? Number(payday) : undefined });
      }
      if (next > 5) { await completeOnboarding(); router.replace("/dashboard"); router.refresh(); }
      else await saveOnboardingStep(next as OnboardingState["step"]);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save your progress. Please try again."); }
    finally { setSaving(false); }
  }
  return <div className="mx-auto w-full min-w-0 max-w-4xl px-4 pb-36 pt-6 sm:px-6 sm:pt-9">
    <header><p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-700">FinTrack · Quick Start</p><div className="mt-4 flex items-center justify-between gap-3"><h1 className="text-2xl font-extrabold tracking-tight">{titles[step-1]}</h1><span className="shrink-0 text-xs font-semibold text-slate-400">Step {step} of 5</span></div><div className="mt-4 grid grid-cols-5 gap-2" aria-label={"Setup step "+step+" of 5"}>{titles.map((title,i) => <div key={title} className={"h-1.5 rounded-full "+(i<step ? "bg-emerald-600" : "bg-slate-200")} />)}</div></header>
    <div className="mt-7">
      {step === 1 && <section className="space-y-5"><p className="text-sm leading-6 text-slate-500">Choose how your income and spending are grouped. You can change this later in Settings.</p><fieldset disabled={saving} className="space-y-3">{([{value:"calendar_month",title:"Calendar month",detail:"From the 1st to the last day of each month."},{value:"pay_cycle",title:"Pay cycle",detail:"Starts on payday. Weekend paydays move back to Friday."}] as const).map(option => <label key={option.value} className={"flex min-w-0 items-start gap-3 rounded-2xl border bg-white p-4 "+(mode===option.value ? "border-emerald-400 ring-1 ring-emerald-100" : "border-slate-200")}><input className="mt-1 h-4 w-4 accent-emerald-700" type="radio" name="setup-cycle" checked={mode===option.value} onChange={() => setMode(option.value)} /><span className="min-w-0"><span className="block text-sm font-bold">{option.title}</span><span className="mt-1 block text-xs leading-5 text-slate-500">{option.detail}</span></span></label>)}</fieldset>{mode==="pay_cycle" && <SettingsField label="Payday" hint="Choose a day from 1 to 28."><input type="number" min="1" max="28" value={payday} onChange={event=>setPayday(event.target.value)} /></SettingsField>}<div className="rounded-2xl bg-emerald-50 p-4"><p className="text-xs font-bold text-emerald-700">YOUR CURRENT PERIOD</p><p className="mt-2 text-sm font-extrabold text-emerald-950">{preview.label}</p></div></section>}
      {step === 2 && <><p className="mb-5 text-sm leading-6 text-slate-500">We started you with five accounts at Rp0. Rename them, correct opening balances, or add and remove accounts to fit your setup.</p><AccountsSettingsView embedded /></>}
      {step === 3 && <><p className="mb-5 text-sm leading-6 text-slate-500">Default mappings make recording transactions faster. All categories can be changed, and you can override an account on each transaction.</p><CategoriesView embedded /></>}
      {step === 4 && <section className="space-y-4"><p className="text-sm leading-6 text-slate-500">Optional: add a vehicle, gadget, or another personal asset. Personal assets are not spending accounts, but they are included in Net Worth and Exit Plan.</p><AssetsView embedded /></section>}
      {step === 5 && <section className="space-y-4"><div className="rounded-2xl border border-emerald-100 bg-white p-5"><span className="grid h-12 w-12 place-items-center rounded-full bg-emerald-100 text-emerald-700"><Check size={24} /></span><h2 className="mt-4 text-lg font-extrabold">Your workspace is ready.</h2><p className="mt-2 text-sm leading-6 text-slate-500">Your setup is saved to your account. A quick tour will show you the key FinTrack areas next.</p></div><div className="divide-y divide-slate-100 rounded-2xl border border-slate-100 bg-white px-4"><SummaryRow label="Financial cycle" value={getFinancialPeriod(data.settings,data.referenceDate).label} /><SummaryRow label="Accounts" value={String(accounts.filter(account=>!account.isGroup).length)} /><SummaryRow label="Active categories" value={String(data.categories.filter(category=>!category.isArchived).length)} /><SummaryRow label="Personal assets" value={String(data.personalAssets.filter(asset=>asset.status==="active").length)} /><SummaryRow label="Opening asset balance" value={formatIdr(accounts.filter(account=>account.type==="asset").reduce((sum,account)=>sum+account.openingBalance,0))} /></div></section>}
    </div>
    <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-100 bg-white/95 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 backdrop-blur"><div className="mx-auto max-w-4xl px-4 sm:px-6">{error && <p role="alert" className="mb-3 text-sm font-semibold text-rose-600">{error}</p>}<div className="flex items-center justify-between gap-3">{step>1 ? <button disabled={saving} onClick={()=>{void navigate(step-1);}} className={secondaryButton}><ArrowLeft size={17} />Back</button> : <span className="text-xs text-slate-400">Saved as you go</span>}<div className="flex items-center gap-2">{step===4 && <button disabled={saving} onClick={()=>{void navigate(5);}} className={secondaryButton}>Skip for now</button>}<button disabled={saving} onClick={()=>{void navigate(step+1);}} className={primaryButton}>{saving ? "Saving…" : step===5 ? "Finish setup" : "Next"}<ArrowRight size={17} /></button></div></div></div></footer>
  </div>;
}
function SummaryRow({label,value}:{label:string;value:string}) { return <div className="flex min-w-0 flex-wrap justify-between gap-2 py-4 text-sm"><span className="text-slate-500">{label}</span><span className="break-words font-bold">{value}</span></div>; }
