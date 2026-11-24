import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { PageHeader } from "@/components/app/app-shell";

export function PlaceholderPage({ title, description }: { title: string; description: string }) {
  return (
    <div className="mx-auto w-full max-w-2xl px-5 py-7 lg:px-10 lg:py-10">
      <PageHeader title={title} />
      <section className="mt-8 rounded-[1.8rem] border border-slate-100 bg-white p-7 shadow-[0_14px_35px_-28px_rgba(15,23,42,0.35)]">
        <span className="inline-flex rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold tracking-wide text-emerald-700">COMING NEXT</span>
        <h2 className="mt-5 text-2xl font-extrabold tracking-[-0.045em] text-slate-950">Coming soon</h2>
        <p className="mt-3 max-w-md leading-7 text-slate-500">{description}</p>
        <Link href="/dashboard" className="mt-7 inline-flex items-center gap-2 text-sm font-bold text-emerald-700 transition hover:text-emerald-800"><ArrowLeft size={17} /> Back to Dashboard</Link>
      </section>
    </div>
  );
}
