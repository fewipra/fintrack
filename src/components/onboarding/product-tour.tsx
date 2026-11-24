"use client";

import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

import { useAuth } from "@/lib/auth";

const steps = [
  { target: "overview", title: "Your monthly overview", body: "See income, total spending, and what remains in the current period." },
  { target: "actions", title: "Record money in seconds", body: "Use these quick actions to add income, expenses, transfers, and debt payments." },
  { target: "navigation", title: "Explore when you need it", body: "Activity keeps history, Debt manages bills, Accounts shows balances, and Insights shows the bigger picture." },
  { target: "settings", title: "Make FinTrack yours", body: "Open Settings to adjust your cycle, accounts, category mapping, appearance, and personal assets." },
];

export function ProductTour() {
  const pathname = usePathname();
  const { user, updateProductTour } = useAuth();
  const [saving, setSaving] = useState(false);
  const activeOnDashboard = pathname === "/dashboard";
  const status = user?.productTour.status;
  const step = user?.productTour.step ?? 0;
  if (!user || !activeOnDashboard) return null;
  async function setTour(nextStatus: "in_progress" | "completed" | "skipped", nextStep = 0) {
    if (saving) return;
    setSaving(true);
    try { await updateProductTour(nextStatus, nextStep as 0 | 1 | 2 | 3 | 4); }
    finally { setSaving(false); }
  }
  if (status === "not_started") return <TourWelcome pending={saving} onStart={() => void setTour("in_progress", 1)} onSkip={() => void setTour("skipped")} />;
  if (status !== "in_progress" || step < 1 || step > steps.length) return null;
  const current = steps[step - 1];
  return <TourOverlay step={step} title={current.title} body={current.body} target={current.target} pending={saving} onBack={step > 1 ? () => void setTour("in_progress", step - 1) : undefined} onNext={() => void setTour(step === steps.length ? "completed" : "in_progress", step === steps.length ? 0 : step + 1)} onSkip={() => void setTour("skipped")} />;
}

function TourWelcome({ pending, onStart, onSkip }: { pending: boolean; onStart: () => void; onSkip: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return <div className="fixed inset-0 z-[70] grid place-items-end bg-slate-950/45 p-4 sm:place-items-center" role="presentation"><section ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="tour-welcome-title" className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl outline-none dark:bg-[#13211c]"><p className="text-xs font-bold uppercase tracking-[0.15em] text-emerald-700 dark:text-emerald-300">FinTrack quick tour</p><h2 id="tour-welcome-title" className="mt-3 text-2xl font-extrabold tracking-[-0.04em] text-slate-950 dark:text-slate-50">Your workspace is ready.</h2><p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">Take a short tour of the four areas that help you record and understand your money.</p><div className="mt-6 grid gap-3"><button type="button" disabled={pending} onClick={onStart} className="min-h-12 rounded-2xl bg-emerald-700 px-4 text-sm font-extrabold text-white hover:bg-emerald-800">Start quick tour</button><button type="button" disabled={pending} onClick={onSkip} className="min-h-11 rounded-2xl px-4 text-sm font-bold text-slate-600 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">Explore on my own</button></div></section></div>;
}

function TourOverlay({ step, target, title, body, pending, onBack, onNext, onSkip }: { step: number; target: string; title: string; body: string; pending: boolean; onBack?: () => void; onNext: () => void; onSkip: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  useEffect(() => {
    const update = () => {
      const matching = [...document.querySelectorAll<HTMLElement>(`[data-product-tour="${target}"]`)];
      setRect(matching.map((element) => element.getBoundingClientRect()).find((candidate) => candidate.width > 0 && candidate.height > 0) ?? null);
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => { window.removeEventListener("resize", update); window.removeEventListener("scroll", update, true); };
  }, [target]);
  useEffect(() => {
    ref.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onSkip(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onSkip]);
  const highlight = rect ? { left: Math.max(8, rect.left - 6), top: Math.max(8, rect.top - 6), width: Math.min(window.innerWidth - 16, rect.width + 12), height: Math.min(window.innerHeight - 16, rect.height + 12) } : null;
  return <div className="fixed inset-0 z-[70]" role="presentation"><div className="absolute inset-0 bg-slate-950/55" />{highlight && <div aria-hidden="true" className="pointer-events-none absolute rounded-2xl ring-4 ring-emerald-400 ring-offset-2 ring-offset-slate-950/20" style={highlight} />}<section ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="tour-step-title" className="absolute inset-x-4 bottom-[calc(6rem+env(safe-area-inset-bottom))] mx-auto w-auto max-w-sm rounded-3xl bg-white p-5 shadow-2xl outline-none dark:bg-[#13211c] lg:bottom-6 lg:right-6 lg:left-auto"><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-700 dark:text-emerald-300">Step {step} of {steps.length}</p><h2 id="tour-step-title" className="mt-2 text-lg font-extrabold tracking-[-0.03em] text-slate-950 dark:text-slate-50">{title}</h2></div><button type="button" disabled={pending} onClick={onSkip} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800" aria-label="Skip quick tour"><X size={19} /></button></div><p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">{body}</p><div className="mt-5 flex items-center justify-between gap-3">{onBack ? <button type="button" disabled={pending} onClick={onBack} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-bold text-slate-600 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"><ArrowLeft size={16} />Back</button> : <span />}{<button type="button" disabled={pending} onClick={onNext} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-extrabold text-white hover:bg-emerald-800">{step === steps.length ? "Finish" : "Next"}<ArrowRight size={16} /></button>}</div></section></div>;
}

export function ContextTip({ tip, title, children }: { tip: "debt" | "insights" | "assets"; title: string; children: React.ReactNode }) {
  const { user, dismissProductTip } = useAuth();
  const [closing, setClosing] = useState(false);
  if (!user || user.productTour.dismissedTips.includes(tip)) return null;
  return <aside className="mt-4 flex min-w-0 items-start gap-3 rounded-2xl border border-emerald-100 bg-emerald-50 p-4 text-emerald-950 dark:border-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-50"><span className="min-w-0 flex-1"><span className="block text-sm font-extrabold">{title}</span><span className="mt-1 block text-sm leading-5 text-emerald-900/80 dark:text-emerald-100">{children}</span></span><button type="button" disabled={closing} onClick={() => { setClosing(true); void dismissProductTip(tip).catch(() => setClosing(false)); }} className="shrink-0 rounded-lg px-2 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-100 dark:text-emerald-100 dark:hover:bg-emerald-900">Got it</button></aside>;
}
