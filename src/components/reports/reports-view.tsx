"use client";

import Link from "next/link";
import { ArrowLeft, Check, FileDown, FileSpreadsheet, FileText, LoaderCircle } from "lucide-react";
import { useMemo, useState } from "react";

import { PageHeader } from "@/components/app/app-shell";
import { useLocalDay } from "@/components/finance/use-local-day";
import { getFinancialPeriod } from "@/lib/finance/calculations";
import { downloadExcelReport, downloadMarkdownReport, downloadPdfReport } from "@/lib/finance/report-exporters";
import { defaultReportSections, buildReportSnapshot } from "@/lib/finance/reporting";
import { formatIdr } from "@/lib/finance/format";
import { useFinance } from "@/lib/finance/store";
import { useAuth } from "@/lib/auth";
import { usePreferences } from "@/lib/preferences";
import type { ReportOptions, ReportSection } from "@/lib/finance/types";

type ExportKind = "pdf" | "xlsx" | "md";
const sections: Array<{ id: ReportSection; en: string; idLabel: string; detail: string; detailId: string }> = [
  { id: "summary", en: "Summary", idLabel: "Ringkasan", detail: "Income, spending, remaining, assets, debt, and net worth.", detailId: "Pemasukan, pengeluaran, sisa, aset, utang, dan kekayaan bersih." },
  { id: "transactions", en: "Transactions", idLabel: "Transaksi", detail: "Every transaction in the selected date range.", detailId: "Setiap transaksi pada rentang tanggal pilihan." },
  { id: "categories", en: "Expenses by category", idLabel: "Pengeluaran per kategori", detail: "Expense totals, including the PDF category chart.", detailId: "Total pengeluaran, termasuk grafik kategori di PDF." },
  { id: "accounts", en: "Accounts", idLabel: "Akun", detail: "Balances as of the selected end date.", detailId: "Saldo per tanggal akhir yang dipilih." },
  { id: "debt", en: "Debt", idLabel: "Utang", detail: "Outstanding balances and monthly payments.", detailId: "Sisa utang dan cicilan bulanan." },
  { id: "financial-plan", en: "Financial Plan", idLabel: "Rencana Keuangan", detail: "Plan cycles that overlap the selected dates.", detailId: "Siklus rencana yang beririsan dengan tanggal pilihan." },
  { id: "personal-assets", en: "Personal Assets", idLabel: "Aset Pribadi", detail: "Personal asset values and liquidation estimates.", detailId: "Nilai aset pribadi dan estimasi likuidasi." },
  { id: "exit-plan", en: "Exit Plan", idLabel: "Rencana Keluar", detail: "Available contract exit projections.", detailId: "Proyeksi rencana keluar yang tersedia." },
];

export function ReportsView() {
  const { data } = useFinance(); const { user } = useAuth(); const { locale } = usePreferences(); const today = useLocalDay(data.referenceDate);
  const active = useMemo(() => getFinancialPeriod(data.settings, today), [data.settings, today]);
  const [options, setOptions] = useState<ReportOptions>(() => ({ startDate: active.startDate, endDate: active.endDate, sections: defaultReportSections }));
  const [exporting, setExporting] = useState<ExportKind | null>(null); const [error, setError] = useState("");
  const id = locale === "id";
  const snapshot = useMemo(() => buildReportSnapshot(data, user?.name ?? "FinTrack user", locale, options), [data, locale, options, user?.name]);
  const validDateRange = options.startDate && options.endDate && options.startDate <= options.endDate;
  const remaining = snapshot.summary.incomeTotal + snapshot.summary.borrowingProceeds + snapshot.summary.investmentProceeds - snapshot.summary.spendingTotal - snapshot.summary.savingsAllocationTotal;

  function toggleSection(section: ReportSection) {
    setOptions((current) => ({ ...current, sections: current.sections.includes(section) ? current.sections.filter((item) => item !== section) : [...current.sections, section] }));
  }
  function useActiveCycle() { setOptions((current) => ({ ...current, startDate: active.startDate, endDate: active.endDate })); }
  async function exportFile(kind: ExportKind) {
    if (!validDateRange || !options.sections.length || exporting) return;
    setError(""); setExporting(kind);
    try {
      if (kind === "pdf") await downloadPdfReport(snapshot, options);
      else if (kind === "xlsx") await downloadExcelReport(snapshot, options);
      else downloadMarkdownReport(snapshot, options);
    } catch (reason) { setError(reason instanceof Error ? reason.message : (id ? "File tidak dapat dibuat." : "The file could not be generated.")); }
    finally { setExporting(null); }
  }

  return <div className="mx-auto w-full max-w-5xl px-5 py-7 lg:px-10 lg:py-10">
    <PageHeader title={id ? "Laporan" : "Reports"} />
    <Link href="/insights" className="mt-3 inline-flex min-h-10 items-center gap-1 text-sm font-extrabold text-emerald-700"><ArrowLeft size={17} />{id ? "Kembali ke Wawasan" : "Back to Insights"}</Link>
    <section className="mt-5 rounded-[1.7rem] bg-emerald-950 p-5 text-white sm:p-6"><p className="text-xs font-bold uppercase tracking-[0.12em] text-emerald-300">FinTrack</p><h2 className="mt-2 text-2xl font-extrabold tracking-[-0.05em]">{id ? "Buat laporan keuangan" : "Build a financial report"}</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-emerald-100">{id ? "Pilih rentang tanggal dan data yang ingin disertakan. File dibuat langsung di perangkat ini." : "Choose a date range and the data to include. Files are generated directly on this device."}</p></section>
    <section className="mt-5 rounded-[1.55rem] border border-slate-100 bg-white p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-base font-extrabold">{id ? "Periode laporan" : "Report period"}</h2><p className="mt-1 text-xs leading-5 text-slate-500">{id ? "Default mengikuti siklus keuangan aktif." : "Defaults to your active financial cycle."}</p></div><button type="button" onClick={useActiveCycle} className="min-h-10 rounded-xl bg-emerald-50 px-3 text-xs font-extrabold text-emerald-700">{id ? "Gunakan siklus aktif" : "Use active cycle"}</button></div><div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2"><DateField label={id ? "Tanggal mulai" : "Start date"} value={options.startDate} onChange={(startDate) => setOptions((current) => ({ ...current, startDate }))} /><DateField label={id ? "Tanggal akhir" : "End date"} value={options.endDate} onChange={(endDate) => setOptions((current) => ({ ...current, endDate }))} /></div>{!validDateRange && <p role="alert" className="mt-3 text-sm font-bold text-rose-600">{id ? "Tanggal akhir harus sama atau setelah tanggal mulai." : "The end date must be on or after the start date."}</p>}</section>
    <section className="mt-5 rounded-[1.55rem] border border-slate-100 bg-white p-5"><h2 className="text-base font-extrabold">{id ? "Bagian laporan" : "Report sections"}</h2><p className="mt-1 text-xs leading-5 text-slate-500">{id ? "Pilih data yang ingin dimasukkan ke semua format file." : "Choose the data to include in every file format."}</p><div className="mt-4 grid gap-2 sm:grid-cols-2">{sections.map((section) => { const checked = options.sections.includes(section.id); return <button key={section.id} type="button" onClick={() => toggleSection(section.id)} className={`flex min-h-16 min-w-0 items-start gap-3 rounded-2xl border p-3 text-left transition ${checked ? "border-emerald-300 bg-emerald-50" : "border-slate-100 bg-white hover:border-slate-200"}`}><span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border ${checked ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 bg-white"}`}>{checked && <Check size={14} strokeWidth={3} />}</span><span className="min-w-0"><span className="block text-sm font-extrabold text-slate-900">{id ? section.idLabel : section.en}</span><span className="mt-0.5 block text-xs leading-5 text-slate-500">{id ? section.detailId : section.detail}</span></span></button>; })}</div>{!options.sections.length && <p role="alert" className="mt-3 text-sm font-bold text-rose-600">{id ? "Pilih setidaknya satu bagian laporan." : "Choose at least one report section."}</p>}</section>
    <section className="mt-5 grid gap-3 sm:grid-cols-3"><Metric label={id ? "Pemasukan" : "Income"} value={snapshot.summary.incomeTotal} tone="emerald" /><Metric label={id ? "Total pengeluaran" : "Total spending"} value={snapshot.summary.spendingTotal} tone="rose" /><Metric label={id ? "Sisa setelah alokasi" : "Remaining after allocation"} value={remaining} tone={remaining >= 0 ? "emerald" : "rose"} /></section>
    <section className="mt-5 rounded-[1.55rem] border border-slate-100 bg-white p-5"><div><h2 className="text-base font-extrabold">{id ? "Unduh laporan" : "Download report"}</h2><p className="mt-1 text-xs leading-5 text-slate-500">{id ? "PDF menyertakan grafik ringkas jika Ringkasan dan Pengeluaran per kategori dipilih." : "PDF includes compact charts when Summary and Expenses by category are selected."}</p></div><div className="mt-4 grid gap-2 sm:grid-cols-3"><ExportButton icon={FileText} label="PDF" detail={id ? "Siap dibagikan atau dicetak" : "Share or print"} pending={exporting === "pdf"} disabled={!validDateRange || !options.sections.length || Boolean(exporting)} onClick={() => void exportFile("pdf")} /><ExportButton icon={FileSpreadsheet} label="Excel (.xlsx)" detail={id ? "Satu sheet per bagian" : "One sheet per section"} pending={exporting === "xlsx"} disabled={!validDateRange || !options.sections.length || Boolean(exporting)} onClick={() => void exportFile("xlsx")} /><ExportButton icon={FileDown} label="Markdown (.md)" detail={id ? "Mudah diarsipkan" : "Easy to archive"} pending={exporting === "md"} disabled={!validDateRange || !options.sections.length || Boolean(exporting)} onClick={() => void exportFile("md")} /></div>{error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700">{error}</p>}</section>
  </div>;
}

function DateField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) { return <label className="block text-sm font-bold text-slate-700"><span>{label}</span><input type="date" value={value} onChange={(event) => onChange(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-base text-slate-800" /></label>; }
function Metric({ label, value, tone }: { label: string; value: number; tone: "emerald" | "rose" }) { return <div className="min-w-0 rounded-2xl border border-slate-100 bg-white p-4"><p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</p><p className={`mt-1 break-words text-lg font-extrabold tabular-nums tracking-[-0.04em] ${tone === "emerald" ? "text-emerald-700" : "text-rose-600"}`}>{formatIdr(value)}</p></div>; }
function ExportButton({ icon: Icon, label, detail, pending, disabled, onClick }: { icon: typeof FileText; label: string; detail: string; pending: boolean; disabled: boolean; onClick: () => void }) { return <button type="button" disabled={disabled} onClick={onClick} className="flex min-h-20 min-w-0 items-center gap-3 rounded-2xl bg-slate-900 p-4 text-left text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10">{pending ? <LoaderCircle size={19} className="animate-spin" /> : <Icon size={19} />}</span><span className="min-w-0"><span className="block text-sm font-extrabold">{label}</span><span className="mt-1 block text-xs text-slate-300">{pending ? "Generating…" : detail}</span></span></button>; }

