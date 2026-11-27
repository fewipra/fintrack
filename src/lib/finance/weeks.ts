import { offsetDate } from "@/lib/finance/calculations";
import type { BudgetCycle, FinancialTransaction } from "@/lib/finance/types";

export function weekStart(date: string) {
  const weekday = new Date(date + "T00:00:00Z").getUTCDay();
  return offsetDate(date, -((weekday + 6) % 7));
}

export function getWeeklyExpenses(transactions: FinancialTransaction[], month: BudgetCycle | null, today: string, page: number) {
  const currentWeek = weekStart(today);
  const currentSunday = offsetDate(currentWeek, 6);
  const totals = new Map<string, number>();
  let earliest = currentWeek;
  for (const transaction of transactions) {
    if (transaction.type !== "expense") continue;
    if (month ? transaction.date < month.startDate || transaction.date > month.endDate : transaction.date > currentSunday) continue;
    const monday = weekStart(transaction.date);
    totals.set(monday, (totals.get(monday) ?? 0) + transaction.amount);
    if (monday < earliest) earliest = monday;
  }

  const weeksApart = (Date.parse(currentWeek) - Date.parse(earliest)) / (7 * 86_400_000);
  const lastPage = month ? 0 : Math.floor(weeksApart / 6);
  const currentPage = Math.max(0, Math.min(page, lastPage));
  const end = month?.endDate ?? offsetDate(currentSunday, -42 * currentPage);
  const start = month?.startDate ?? offsetDate(end, -41);
  const weeks = [];
  for (let monday = weekStart(start); monday <= end; monday = offsetDate(monday, 7)) {
    const sunday = offsetDate(monday, 6);
    weeks.push({ startDate: monday < start ? start : monday, endDate: sunday > end ? end : sunday, amount: totals.get(monday) ?? 0 });
  }
  return { weeks, currentPage, lastPage, hasExpenses: totals.size > 0 };
}

export function weekRangeFormatter(locale: string) {
  const format = new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return (start: string, end: string) => format.formatRange(new Date(start + "T00:00:00Z"), new Date(end + "T00:00:00Z"));
}
