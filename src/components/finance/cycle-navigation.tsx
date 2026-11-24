"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";

import { getCycleNavigation } from "@/lib/finance/calculations";
import { useFinance } from "@/lib/finance/store";
import type { PeriodRange } from "@/lib/finance/types";

export function useCycleNavigation() {
  const { data } = useFinance();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const navigation = useMemo(() => getCycleNavigation(data, searchParams.get("cycle")), [data, searchParams]);
  const hrefFor = useCallback((targetPath: string, range = navigation.range) => `${targetPath}?cycle=${encodeURIComponent(range.startDate)}`, [navigation.range]);
  const goTo = useCallback((range: PeriodRange) => router.push(hrefFor(pathname, range), { scroll: false }), [hrefFor, pathname, router]);
  return { ...navigation, goTo, hrefFor };
}

export function CycleNavigator({ label, previousRange, nextRange, onSelect }: { label: string; previousRange?: PeriodRange; nextRange?: PeriodRange; onSelect: (range: PeriodRange) => void }) {
  return <div className="mt-2 inline-flex max-w-full items-center rounded-xl border border-slate-100 bg-white p-0.5 shadow-[0_8px_20px_-16px_rgba(15,23,42,0.45)]">
    <button type="button" disabled={!previousRange} onClick={() => previousRange && onSelect(previousRange)} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-50 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-30" aria-label="Previous cycle"><ChevronLeft size={17} /></button>
    <span className="min-w-0 px-1.5 text-center text-xs font-bold text-slate-500 sm:px-3">{label}</span>
    <button type="button" disabled={!nextRange} onClick={() => nextRange && onSelect(nextRange)} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-50 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-30" aria-label="Next cycle"><ChevronRight size={17} /></button>
  </div>;
}
