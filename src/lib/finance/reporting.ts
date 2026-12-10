import { getAccountBalancesAt, getContractExitProjection, getFinancialPlanCycleSummaries, getPeriodSummary, getPeriodTransactions, getExitPlanProjection } from "@/lib/finance/calculations";
import type { FinanceData, PeriodRange, ReportOptions, ReportSection, ReportSnapshot } from "@/lib/finance/types";

export const defaultReportSections: ReportSection[] = ["summary", "transactions", "categories", "accounts", "debt"];

export function createReportRange(startDate: string, endDate: string, locale: "id" | "en"): PeriodRange {
  const format = new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-GB", {
    day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  });
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  return { startDate, endDate, label: format.formatRange(start, end) };
}

/** Builds one immutable view so all export formats use exactly the same values. */
export function buildReportSnapshot(data: FinanceData, ownerName: string, locale: "id" | "en", options: ReportOptions, createdAt = new Date().toISOString()): ReportSnapshot {
  const range = createReportRange(options.startDate, options.endDate, locale);
  const balances = getAccountBalancesAt(data, range.endDate).filter((account) => !account.isGroup);
  const accounts = balances.map((account) => ({ ...account, asOfDate: range.endDate }));
  const debts = data.debts.map((debt) => {
    const account = balances.find((item) => item.id === debt.accountId);
    return { ...debt, outstanding: Math.max(0, account?.currentBalance ?? 0), accountName: account?.name ?? debt.providerName };
  }).sort((left, right) => right.outstanding - left.outstanding || left.providerName.localeCompare(right.providerName));
  const years = new Set([Number(range.startDate.slice(0, 4)), Number(range.endDate.slice(0, 4))]);
  const financialPlanCycles = [...years].flatMap((year) => getFinancialPlanCycleSummaries(data, year))
    .filter((cycle) => cycle.range.endDate >= range.startDate && cycle.range.startDate <= range.endDate);

  return {
    ownerName: ownerName.trim() || "FinTrack user",
    locale,
    createdAt,
    range,
    summary: getPeriodSummary(data, range),
    transactions: getPeriodTransactions(data, range),
    accounts,
    debts,
    financialPlanCycles,
    personalAssets: data.personalAssets,
    exitPlanProjection: getExitPlanProjection(data),
    contractExitProjection: getContractExitProjection(data),
  };
}

export function hasReportSection(options: ReportOptions, section: ReportSection) {
  return options.sections.includes(section);
}

export function reportFileStem(snapshot: ReportSnapshot) {
  return `fintrack-report-${snapshot.range.startDate}-to-${snapshot.range.endDate}`;
}

