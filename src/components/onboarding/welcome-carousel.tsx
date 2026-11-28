"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, ChartNoAxesCombined, Check, Landmark, Layers3, ReceiptText, WalletCards } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const slides = [
  { eyebrow: "A clearer month", title: "Know where your money goes.", description: "See your income, total spending, and what remains this period—all in one place." },
  { eyebrow: "Make it your own", title: "Your accounts. Your everyday life.", description: "Record transactions, choose your categories, and keep debt payments connected to the right accounts." },
  { eyebrow: "See the bigger picture", title: "Understand more. Decide better.", description: "Explore your income, expenses, debt, and net worth with reports for the period you choose." },
];

export function WelcomeCarousel() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [autoplayEnabled, setAutoplayEnabled] = useState(true);
  const [visible, setVisible] = useState(() => typeof document === "undefined" || document.visibilityState === "visible");
  const [reduceMotion, setReduceMotion] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [canHover, setCanHover] = useState(() => typeof window !== "undefined" && window.matchMedia("(hover: hover)").matches);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const move = (delta: number, manual = true) => {
    if (manual) setAutoplayEnabled(false);
    setIndex(current => manual ? Math.max(0, Math.min(slides.length - 1, current + delta)) : (current + delta + slides.length) % slides.length);
  };
  useEffect(() => {
    if (!autoplayEnabled || paused || !visible) return;
    const timer = window.setInterval(() => move(1, false), 5000);
    return () => window.clearInterval(timer);
  }, [autoplayEnabled, paused, reduceMotion, visible]);
  useEffect(() => {
    const onVisibility = () => setVisible(document.visibilityState === "visible");
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const hover = window.matchMedia("(hover: hover)");
    const onMotion = () => setReduceMotion(media.matches);
    const onHover = () => setCanHover(hover.matches);
    document.addEventListener("visibilitychange", onVisibility);
    media.addEventListener("change", onMotion);
    hover.addEventListener("change", onHover);
    return () => { document.removeEventListener("visibilitychange", onVisibility); media.removeEventListener("change", onMotion); hover.removeEventListener("change", onHover); };
  }, []);
  return <main className="relative isolate min-h-dvh overflow-hidden bg-[#003f38] text-white">
    <div className="welcome-glow welcome-glow-top" /><div className="welcome-glow welcome-glow-bottom" /><div className="welcome-orb welcome-orb-one" />
    <div className="ios-welcome-safe relative mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-10 sm:py-10">
      <header className="flex items-center gap-2.5"><span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-400 text-emerald-950"><ChartNoAxesCombined size={24} /></span><span className="text-xl font-extrabold tracking-tight">FinTrack</span></header>
      <section aria-roledescription="carousel" aria-label="Discover FinTrack" tabIndex={0} className="my-auto min-w-0 py-7 outline-none"
        onPointerEnter={() => { if (canHover) setPaused(true); }} onPointerLeave={() => { if (canHover) setPaused(false); }} onFocus={() => setPaused(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false); }}
        onKeyDown={event => { if (event.key === "ArrowRight") { event.preventDefault(); move(1); } if (event.key === "ArrowLeft") { event.preventDefault(); move(-1); } }}
        onTouchStart={event => { touch.current = { x: event.touches[0].clientX, y: event.touches[0].clientY }; }}
        onTouchEnd={event => { if (!touch.current) return; const dx = event.changedTouches[0].clientX - touch.current.x; const dy = event.changedTouches[0].clientY - touch.current.y; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 1 : -1); touch.current = null; }} onTouchCancel={() => { touch.current = null; }}>
        <div className="overflow-hidden"><div className="flex transition-transform ease-out" style={{ transform: `translateX(-${index * 100}%)`, transitionDuration: reduceMotion ? "0ms" : "500ms" }}>{slides.map((slide, slideIndex) => <div key={slide.eyebrow} aria-hidden={slideIndex !== index} className="grid w-full shrink-0 min-w-0 gap-7 sm:gap-10 lg:grid-cols-2 lg:items-center lg:gap-14"><FeatureArtwork index={slideIndex} /><div aria-live="off" className="min-w-0 text-center lg:text-left"><p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">{slide.eyebrow}</p><h1 className="mt-3 text-3xl font-extrabold leading-tight tracking-[-0.05em] sm:text-5xl">{slide.title}</h1><p className="mx-auto mt-4 max-w-md text-sm leading-6 text-emerald-100/80 sm:text-base lg:mx-0">{slide.description}</p></div></div>)}</div></div>
      </section>
      <footer className="mx-auto w-full max-w-md lg:ml-auto lg:mr-0"><div className="mb-3 flex items-center justify-center gap-1" aria-label={"Page "+(index+1)+" of 3"}>{slides.map((item, position) => <button key={item.eyebrow} onClick={() => { setAutoplayEnabled(false); setIndex(position); }} aria-label={"Go to page "+(position+1)} aria-current={position === index ? "step" : undefined} className="grid h-11 w-11 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-white"><span className={"h-2 rounded-full transition-all "+(position === index ? "w-6 bg-white" : "w-2 bg-emerald-100/40")} /></button>)}</div>
        <div className="flex gap-3">{index > 0 && <button onClick={() => move(-1)} aria-label="Previous page" className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-white/25 text-white"><ArrowLeft size={21} /></button>}{index < 2 ? <button onClick={() => move(1)} className="flex min-h-14 flex-1 items-center justify-between rounded-2xl bg-white px-5 text-base font-extrabold text-emerald-950"><span>Next</span><ArrowRight size={21} /></button> : <Link href="/register" className="flex min-h-14 flex-1 items-center justify-between rounded-2xl bg-white px-5 text-base font-extrabold text-emerald-950"><span>Get Started</span><ArrowRight size={21} /></Link>}</div>
        <Link href="/login" className="mt-3 flex min-h-11 items-center justify-center text-sm font-semibold text-emerald-50 hover:text-emerald-200">I already have an account</Link>
      </footer>
    </div>
  </main>;
}

function FeatureArtwork({ index }: { index: number }) {
  return <div aria-hidden="true" className="mx-auto flex min-h-44 w-full max-w-sm items-center justify-center rounded-[2rem] border border-white/10 bg-emerald-950/35 p-5 sm:min-h-64 sm:p-7 lg:min-h-80">
    {index === 0 ? <div className="w-full space-y-3"><div className="flex items-center gap-2 text-sm font-bold text-emerald-200"><WalletCards size={19} />Your monthly overview</div>{["Income","Total spending","Remaining"].map((label,i) => <div key={label} className="flex items-center justify-between rounded-xl bg-white/10 px-4 py-3"><span className="text-xs font-semibold">{label}</span><span className={"h-2 rounded-full "+(i===1 ? "w-12 bg-rose-200" : "w-20 bg-emerald-300")} /></div>)}</div>
    : index === 1 ? <div className="grid w-full grid-cols-2 gap-3">{[{ label: "Accounts", icon: WalletCards }, { label: "Categories", icon: Layers3 }, { label: "Transactions", icon: ReceiptText }, { label: "Debt", icon: Landmark }].map(({label,icon:Icon}) => <div key={label} className="rounded-2xl bg-white/10 p-4 text-center"><Icon size={25} className="mx-auto text-emerald-300" /><p className="mt-2 text-xs font-bold">{label}</p></div>)}</div>
    : <div className="w-full"><div className="flex items-center justify-between text-sm font-bold"><span>Your financial picture</span><Check size={19} className="text-emerald-300" /></div><div className="mt-6 flex h-28 items-end justify-center gap-3">{[45,72,60,88,100,80].map((height,i) => <div key={i} className="w-7 rounded-t-lg bg-gradient-to-t from-emerald-700 to-emerald-300" style={{height:height+"%"}} />)}</div><p className="mt-4 text-center text-xs text-emerald-100/70">Insights that grow with your records</p></div>}
  </div>;
}
