"use client";

import { ChevronLeft, ChevronRight, PencilLine } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";

import { getToday } from "@/lib/finance/format";
import { getCycleNavigation, getCycleForMonth, regularCycleStart, offsetDate } from "@/lib/finance/calculations";
import { useFinance } from "@/lib/finance/store";
import { ResponsiveDialog, SettingsField, primaryButton, secondaryButton } from "@/components/settings/settings-ui";
import { usePreferences } from "@/lib/preferences";

type Cycle = ReturnType<typeof getCycleForMonth>;

function subscribeToLocalDay(notify: () => void) {
  let timer: number;
  const schedule = () => {
    clearTimeout(timer);
    notify();
    const midnight = new Date();
    midnight.setHours(24, 0, 0, 0);
    timer = window.setTimeout(schedule, Math.max(1, midnight.getTime() - Date.now()));
  };
  schedule();
  document.addEventListener("visibilitychange", schedule);
  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", schedule);
  };
}

export function useCycleNavigation() {
  const { data } = useFinance();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const today = useSyncExternalStore(subscribeToLocalDay, getToday, () => data.referenceDate ?? "1970-01-01");
  const navigation = useMemo(() => getCycleNavigation(data, searchParams.get("cycle"), today), [data, searchParams, today]);
  const hrefFor = useCallback((targetPath: string, range = navigation.range) => `${targetPath}?cycle=${encodeURIComponent(range.month)}`, [navigation.range]);
  const goTo = useCallback((range: Cycle) => router.push(hrefFor(pathname, range), { scroll: false }), [hrefFor, pathname, router]);
  return { ...navigation, today, goTo, hrefFor };
}

export function CycleNavigator({ range, previousRange, nextRange, onSelect }: { range: Cycle; previousRange: Cycle; nextRange: Cycle; onSelect: (range: Cycle) => void }) {
  const { data } = useFinance();
  const { locale } = usePreferences();
  const id = locale === "id";
  const [editing, setEditing] = useState(false);
  const label = rangeLabel(range.startDate, range.endDate, locale);
  return <>
    <div className="mt-2 inline-flex max-w-full items-center rounded-xl border border-slate-100 bg-white">
      <button type="button" disabled={range.month <= "0001-01"} onClick={() => onSelect(previousRange)} className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-slate-50" aria-label={id ? "Siklus sebelumnya" : "Previous cycle"}><ChevronLeft size={17} /></button>
      {data.settings.cycleMode === "pay_cycle"
        ? <button type="button" aria-label={(id ? "Sesuaikan awal siklus ini" : "Adjust this cycle start") + " · " + label} onClick={() => setEditing(true)} className="inline-flex min-h-11 min-w-0 items-center gap-2 text-xs font-bold text-emerald-700">{label}<PencilLine size={13} className="shrink-0" /></button>
        : <span className="text-xs font-bold">{label}</span>}
      <button type="button" disabled={range.month >= "9999-12"} onClick={() => onSelect(nextRange)} className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-slate-50" aria-label={id ? "Siklus berikutnya" : "Next cycle"}><ChevronRight size={17} /></button>
    </div>
    {editing && <CycleStartEditor key={range.month} range={range} previous={previousRange} next={nextRange} onClose={() => setEditing(false)} onSaved={() => { onSelect(range); setEditing(false); }} />}
  </>;
}

function rangeLabel(start: string, end: string, locale: string) {
  const fmt = new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return fmt.formatRange(new Date(start + "T00:00:00Z"), new Date(end + "T00:00:00Z"));
}

function CycleStartEditor({ range, previous, next, onClose, onSaved }: { range: Cycle; previous: Cycle; next: Cycle; onClose: () => void; onSaved: () => void }) {
  const { data, setCycleStart } = useFinance();
  const { locale } = usePreferences();
  const id = locale === "id";
  const regular = regularCycleStart(data.settings, range.month);
  const [date, setDate] = useState(range.startDate);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const min = offsetDate(previous.startDate, 1);
  const max = offsetDate(next.startDate < regular ? next.startDate : regular, -1);
  const restoring = date === regular && range.startDate !== regular;
  const valid = date !== range.startDate && (restoring ? date < next.startDate : date >= min && date <= max);
  async function save() {
    if (pending || !valid) return;
    setPending(true);
    try { await setCycleStart(range.month, restoring ? null : date); onSaved(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : (id ? "Gagal menyimpan tanggal." : "Could not save the date.")); setPending(false); }
  }
  return <ResponsiveDialog title={id ? "Sesuaikan awal siklus ini" : "Adjust this cycle start"} pending={pending} onClose={onClose} onSubmit={event => { event.preventDefault(); void save(); }} footer={<>
    <button type="button" className={secondaryButton} onClick={onClose}>{id ? "Batal" : "Cancel"}</button>
    <button type="submit" disabled={!valid} className={primaryButton}>{id ? "Simpan" : "Save"}</button></>}>
    <p className="text-sm">{id ? "Jadwal normal" : "Regular payday"} · {regular}</p>
    <SettingsField label={id ? "Tanggal mulai pengganti" : "Adjusted start date"}><input required type="date" value={date} min={min} max={restoring ? regular : max} onChange={event => { setDate(event.target.value); setError(""); }} /></SettingsField>
    {range.startDate !== regular && <button type="button" disabled={regular >= next.startDate} onClick={() => setDate(regular)} className="min-h-11 text-sm font-bold text-emerald-700">{id ? "Kembalikan ke jadwal normal" : "Restore regular payday"}</button>}
    <div className="rounded-xl bg-slate-50 p-3 text-sm"><p>{id ? "Saat ini" : "Current range"} · {rangeLabel(range.startDate,range.endDate,locale)}</p>
      {valid && <><p>{id ? "Setelah disimpan" : "After saving"} · {rangeLabel(date,range.endDate,locale)}</p><p>{id ? "Siklus sebelumnya" : "Previous cycle"} · {rangeLabel(previous.startDate,offsetDate(date,-1),locale)}</p></>}
    </div>
    {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
  </ResponsiveDialog>;
}
