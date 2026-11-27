import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { formatIdr } from "@/lib/finance/format";
import type { BudgetCycle, FinancialTransaction } from "@/lib/finance/types";
import { getWeeklyExpenses, weekRangeFormatter } from "@/lib/finance/weeks";
import { usePreferences } from "@/lib/preferences";

export function WeeklyExpenses({ transactions, month, today }: { transactions: FinancialTransaction[]; month: BudgetCycle | null; today: string }) {
  const { locale } = usePreferences();
  const id = locale === "id";
  const [page, setPage] = useState(0);
  const [selectedDate, setSelectedDate] = useState("");
  const { weeks, currentPage, lastPage, hasExpenses } = useMemo(() => getWeeklyExpenses(transactions, month, today, page), [transactions, month, today, page]);
  const selected = weeks.find(week => week.startDate === selectedDate) ?? weeks[weeks.length - 1];
  const maximum = Math.max(1, ...weeks.map(week => week.amount));
  const rangeLabel = weekRangeFormatter(locale);
  const shortDate = new Intl.DateTimeFormat(id ? "id-ID" : "en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const navButton = "grid size-11 place-items-center rounded-xl border border-slate-200 text-slate-600 disabled:opacity-35";
  return <section className="min-w-0 rounded-[1.55rem] border border-slate-100 bg-white p-5">
    <header className="flex items-center justify-between gap-2">
      <h2 className="text-base font-extrabold">{id ? "Pengeluaran mingguan" : "Weekly expenses"}</h2>
      {!month && lastPage > 0 && <div className="flex gap-1">
        <button type="button" aria-label={id ? "Enam pekan sebelumnya" : "Previous six weeks"} disabled={currentPage >= lastPage} onClick={() => setPage(currentPage + 1)} className={navButton}><ChevronLeft size={17} /></button>
        <button type="button" aria-label={id ? "Enam pekan berikutnya" : "Next six weeks"} disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)} className={navButton}><ChevronRight size={17} /></button>
      </div>}
    </header>
    {!month && !hasExpenses ? <p className="mt-4 text-sm text-slate-500">{id ? "Belum ada pengeluaran." : "No expenses yet."}</p> : <>
      <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <span className="text-sm font-medium text-slate-600">{rangeLabel(selected.startDate, selected.endDate)}</span>
        <strong className="text-base tabular-nums text-emerald-700">{formatIdr(selected.amount)}</strong>
      </div>
      <div className="mt-3 flex gap-1">
        {weeks.map(week => <button type="button" key={week.startDate}
          aria-label={`${rangeLabel(week.startDate, week.endDate)} · ${formatIdr(week.amount)}`} aria-pressed={week === selected}
          onClick={() => setSelectedDate(week.startDate)} onFocus={() => setSelectedDate(week.startDate)}
          className="min-w-0 flex-1 rounded-lg focus-visible:outline-2 focus-visible:outline-emerald-600">
          <span className="flex h-24 items-end justify-center border-b border-slate-200 px-1" aria-hidden="true">
            <span className={`w-full max-w-12 rounded-t-md ${week === selected ? "bg-emerald-700" : "bg-emerald-300"}`}
              style={{ height: week.amount ? `max(2px, ${100 * week.amount / maximum}%)` : 0 }} />
          </span>
          <span className="mt-2 block text-[11px] font-semibold text-slate-600">{shortDate.format(new Date(week.startDate + "T00:00:00Z"))}</span>
        </button>)}
      </div>
    </>}
  </section>;
}
