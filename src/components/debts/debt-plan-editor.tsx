"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useFinance } from "@/lib/finance/store";
import { getDebtSchedule, getFinancialPeriod, getCycleForMonth, shiftCycleMonth } from "@/lib/finance/calculations";
import { formatIdr } from "@/lib/finance/format";
import type { Debt } from "@/lib/finance/types";
import { usePreferences } from "@/lib/preferences";
import { ResponsiveDialog, SettingsField, primaryButton, secondaryButton } from "@/components/settings/settings-ui";
import { RupiahInput } from "@/components/transactions/rupiah-input";

export function DebtPlanEditor({ debt, onClose }: { debt: Debt; onClose: () => void }) {
  const { data, accounts, replaceDebtSchedule, refresh } = useFinance();
  const id = usePreferences().locale === "id";
  // Keep the opening snapshot for optimistic concurrency even if the workspace refreshes while editing.
  const [snapshot] = useState(() => {
    const balance = accounts.find(account => account.id === debt.accountId)?.currentBalance ?? 0;
    const startMonth = getFinancialPeriod(data.settings, data.referenceDate).month;
    const previous = (data.debtPaymentPlans ?? []).filter(item => item.debtId === debt.id).sort((a,b) => a.cycleStartDate.localeCompare(b.cycleStartDate));
    return { balance, startMonth, settings: data.settings, previous, schedule: getDebtSchedule(data, debt.id, balance) };
  });
  const { balance, startMonth, schedule, settings } = snapshot;
  const [draft, setDraft] = useState<Record<string,string>>({});
  const [editedMonth, setEditedMonth] = useState<string>();
  const [repeat, setRepeat] = useState<string | null>(null);
  const [limit, setLimit] = useState(24);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const title = (id ? "Jadwal · " : "Schedule · ") + debt.providerName;
  if (settings.cycleMode !== "pay_cycle") return <ResponsiveDialog title={title} onClose={onClose} footer={<button type="button" onClick={onClose} className={secondaryButton}>{id ? "Tutup" : "Close"}</button>}>
    <Link href="/settings/cycle" className="text-emerald-700 underline">{id ? "Atur siklus gajian terlebih dahulu" : "Set up your pay cycle first"}</Link></ResponsiveDialog>;

  const rows: Array<{ month: string; raw: string; target: number; paid: number; remaining: number }> = [];
  const lastScheduled = [...schedule.keys()].sort().at(-1);
  let remaining = balance;
  let repeated = 0;
  let invalid = false;
  let month = startMonth;
  let beyondCalendar = false;
  // Rows after a repeat use its gross target, less payments already recorded in that cycle.
  while (remaining > 0 && month <= "9999-12") {
    const entry = schedule.get(month);
    const paid = entry?.paid ?? 0;
    const previousTarget = entry ? entry.target || paid : undefined;
    const defaultAmount = previousTarget ?? (lastScheduled && month < lastScheduled ? 0 : month === startMonth ? debt.monthlyPayment ?? undefined : undefined);
    const typed = draft[month];
    const adjustedDraft = typed && editedMonth && month > editedMonth ? String(Math.min(Number(typed), remaining + paid)) : typed;
    const raw = repeat && month > repeat ? String(Math.min(repeated, remaining + paid))
      : adjustedDraft ?? (defaultAmount === undefined ? "" : String(Math.min(defaultAmount, remaining + paid)));
    const target = Number(raw);
    invalid = !Number.isSafeInteger(target) || target > remaining + paid;
    remaining = Math.max(0, remaining - Math.max(0, target - paid));
    rows.push({ month, raw, target, paid, remaining });
    if (month === repeat) {
      repeated = target;
      const slots = (9999 - Number(month.slice(0,4))) * 12 + 12 - Number(month.slice(5));
      if (target && remaining > slots * target) { beyondCalendar = true; break; }
    }
    if (raw === "" || invalid || (repeat === month && !repeated) || month === "9999-12") break;
    month = shiftCycleMonth(month, 1);
  }
  const complete = rows.length > 0 && !invalid && remaining === 0;
  function changeTarget(month: string, value: string) {
    setEditedMonth(month);
    setDraft(current => {
      const next = { ...current };
      // Commit downstream caps already visible before starting another edit.
      for (const row of rows) {
        if (next[row.month] !== undefined) next[row.month] = row.raw;
      }
      next[month] = value;
      return next;
    });
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving || !complete) return;
    setSaving(true); setError("");
    try {
      await replaceDebtSchedule({ debtId: debt.id, startMonth, expectedBalance: balance, previous: snapshot.previous, amounts: rows.map(row => row.target) });
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : (id ? "Jadwal gagal disimpan." : "Could not save schedule."));
      void refresh().catch(() => undefined);
    } finally { setSaving(false); }
  }
  const history = [...schedule.entries()].filter(([m, row]) => (m < startMonth || balance === 0) && row.paid > 0).sort(([a], [b]) => b.localeCompare(a));
  const dateFormat = new Intl.DateTimeFormat(id ? "id-ID" : "en-GB", { day:"numeric", month:"short", year:"numeric", timeZone:"UTC" });
  function periodLabel(month: string) {
    const range = getCycleForMonth(settings, month);
    return dateFormat.formatRange(new Date(range.startDate + "T00:00:00Z"), new Date(range.endDate + "T00:00:00Z"));
  }
  return <ResponsiveDialog title={title} pending={saving} onClose={onClose} onSubmit={save} footer={<>
    <button type="button" onClick={onClose} className={secondaryButton}>{id ? "Batal" : "Cancel"}</button>
    <button type="submit" disabled={!complete} className={primaryButton + " disabled:opacity-50"}>{id ? "Simpan jadwal" : "Save schedule"}</button></>}>
    <p className="text-sm font-semibold">{id ? "Sisa utang" : "Outstanding debt"} · {formatIdr(balance)}</p>
    {history.length > 0 && <details className="rounded-2xl border border-slate-200 p-3 text-sm">
      <summary className="cursor-pointer font-semibold">{id ? "Riwayat pembayaran" : "Payment history"} ({history.length})</summary>
      {history.map(([m, row]) => <p key={m} className="mt-2">{periodLabel(m)} · {formatIdr(row.paid)} {row.target > 0 && row.paid >= row.target ? (id ? "· Terpenuhi" : "· Fulfilled") : ""}</p>)}
    </details>}
    {rows.slice(0,limit).map(row => {
      const generated = Boolean(repeat && row.month > repeat);
      return <section key={row.month} className="space-y-2 rounded-2xl border border-slate-200 p-3">
        <h3 className="text-sm font-bold">{periodLabel(row.month)}</h3>
        <fieldset disabled={generated}><SettingsField label={id ? "Target pembayaran" : "Payment target"}><RupiahInput value={row.raw} onChange={value => changeTarget(row.month, value)} /></SettingsField></fieldset>
        <p className="text-xs">{id ? "Sudah dibayar" : "Paid"} · {formatIdr(row.paid)}{row.paid > 0 && row.paid >= row.target && row.target > 0 && <strong className="ml-2 text-emerald-700">{id ? "Terpenuhi" : "Fulfilled"}</strong>}</p>
        <p className="text-xs">{id ? "Sisa target" : "Still planned"} · {formatIdr(Math.max(0,row.target-row.paid))}</p>
        <p className="text-xs">{id ? "Sisa utang setelah siklus" : "Balance after cycle"} · {formatIdr(row.remaining)}</p>
        {!generated && (row.remaining > 0 || row.month === repeat) && <label className="flex min-h-11 items-center gap-2 text-xs font-semibold">
          <input type="checkbox" checked={repeat === row.month} disabled={row.target <= 0 && repeat !== row.month} onChange={event => {
            if (event.target.checked) setRepeat(row.month);
            else { setDraft(Object.fromEntries(rows.map(r => [r.month,r.raw]))); setRepeat(null); }
          }} />{id ? "Ulangi nominal ini sampai lunas" : "Repeat this amount until paid off"}</label>}
      </section>;
    })}
    {rows.length > limit && <button type="button" onClick={() => setLimit(limit + 24)} className={secondaryButton}>{id ? "Tampilkan siklus berikutnya" : "Show more cycles"} ({rows.length-limit})</button>}
    {beyondCalendar && <p role="alert">{id ? "Nominal ini terlalu kecil untuk melunasi utang dalam rentang kalender." : "This installment is too small to finish within the supported calendar."}</p>}
    {invalid && <p role="alert">{id ? "Target melebihi sisa utang yang dapat dijadwalkan." : "The target exceeds the remaining debt."}</p>}
    {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
  </ResponsiveDialog>;
}
