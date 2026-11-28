import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { FinTrackMark } from "@/components/fintrack-mark";

export function AuthShell({ children, eyebrow, title, description }: { children: React.ReactNode; eyebrow: string; title: string; description: string }) {
  return (
    <main className="ios-auth-safe min-h-dvh bg-[#f7faf8] px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-8 sm:py-8">
      <div className="mx-auto grid min-h-[calc(100dvh-2.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] max-w-6xl overflow-hidden rounded-[2rem] bg-white shadow-[0_18px_60px_-28px_rgba(11,70,45,0.2)] sm:min-h-[calc(100dvh-4rem)] lg:grid-cols-[0.95fr_1.05fr]">
        <section className="relative hidden overflow-hidden bg-emerald-800 p-12 text-white lg:flex lg:flex-col">
          <div className="relative z-10"><FinTrackMark dark /></div>
          <div className="relative z-10 my-auto max-w-sm">
            <p className="mb-5 text-sm font-bold tracking-[0.16em] text-emerald-200">START SIMPLE</p>
            <h2 className="text-5xl font-extrabold leading-[1.04] tracking-[-0.06em]">Your money, easier to understand.</h2>
            <p className="mt-6 text-base leading-7 text-emerald-100">Track daily transactions and see the insights that matter to you.</p>
          </div>
          <p className="relative z-10 text-sm text-emerald-200">FinTrack · Your personal finance companion</p>
          <div className="absolute -right-32 -top-24 h-72 w-72 rounded-full border-[34px] border-emerald-600/45" />
          <div className="absolute -bottom-36 -left-24 h-80 w-80 rounded-full border-[48px] border-emerald-700/80" />
        </section>

        <section className="flex min-h-[calc(100dvh-2.5rem)] flex-col px-6 py-7 sm:px-12 sm:py-10 lg:min-h-0 lg:px-16 lg:py-12">
          <div className="flex items-center justify-between lg:hidden">
            <FinTrackMark />
            <Link href="/" className="rounded-full p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900" aria-label="Back to welcome"><ArrowLeft size={20} /></Link>
          </div>
          <Link href="/" className="mt-7 hidden w-fit items-center gap-2 text-sm font-semibold text-slate-500 transition hover:text-emerald-700 lg:inline-flex"><ArrowLeft size={16} /> Back to welcome</Link>
          <div className="my-auto w-full max-w-sm py-12 lg:py-8">
            <p className="text-xs font-bold tracking-[0.14em] text-emerald-700">{eyebrow}</p>
            <h1 className="mt-3 text-4xl font-extrabold tracking-[-0.055em] text-slate-950">{title}</h1>
            <p className="mt-3 text-base leading-7 text-slate-500">{description}</p>
            {children}
          </div>
        </section>
      </div>
    </main>
  );
}
