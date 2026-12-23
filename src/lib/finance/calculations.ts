import type { AccountWithBalance, BudgetCycle, BudgetSummary, ContractExitProjectionCycle, DashboardSummary, DebtDashboardSummary, DebtGroupSummary, DebtType, EnrichedTransaction, ExitPlanProjectionMonth, FinanceData, FinancialPlanCycleSummary, FinancialTransaction, FinanceSettings, PersonalAssetSummary, PeriodRange, PeriodSummary, WeeklyBudgetGuide } from "@/lib/finance/types";

const DAY_MS = 86_400_000;

function toUtcDate(value: string) { return new Date(`${value}T00:00:00Z`); }
function toDateKey(value: Date) { return value.toISOString().split("T")[0]; }

export function getSalaryCycle(referenceDate: string): BudgetCycle {
  const reference = toUtcDate(referenceDate);
  const getCycleStart = (year: number, month: number) => {
    const payDate = new Date(Date.UTC(year, month, 25));
    const weekday = payDate.getUTCDay();
    if (weekday === 6) payDate.setUTCDate(24);
    if (weekday === 0) payDate.setUTCDate(23);
    return payDate;
  };
  let start = getCycleStart(reference.getUTCFullYear(), reference.getUTCMonth());
  if (reference < start) start = getCycleStart(reference.getUTCFullYear(), reference.getUTCMonth() - 1);
  const nextStart = getCycleStart(start.getUTCFullYear(), start.getUTCMonth() + 1);
  const end = new Date(nextStart);
  end.setUTCDate(end.getUTCDate() - 1);
  return { startDate: toDateKey(start), endDate: toDateKey(end) };
}

export function isDateInCycle(date: string, cycle: BudgetCycle) {
  return date >= cycle.startDate && date <= cycle.endDate;
}

export function formatCycleLabel(cycle: BudgetCycle) {
  const format = new Intl.DateTimeFormat("en-US", { day: "numeric", month: "short", timeZone: "UTC" });
  return `${format.format(toUtcDate(cycle.startDate))} – ${format.format(toUtcDate(cycle.endDate))}`;
}


const DEFAULT_REFERENCE_DATE = "1970-01-01";

/** Nominal month is the identity even when an early payday falls in the preceding month. */
export function shiftCycleMonth(month: string, offset: number) {
  const date = toUtcDate(month + "-01");
  date.setUTCMonth(date.getUTCMonth() + offset);
  return toDateKey(date).slice(0, -3);
}

export function regularCycleStart(settings: FinanceSettings, month: string) {
  const date = toUtcDate(month + "-01");
  if (settings.cycleMode === "pay_cycle") {
    date.setUTCDate(Math.min(28, Math.max(1, settings.payday ?? 25)));
    const weekday = date.getUTCDay();
    if (weekday === 6 || weekday === 0) date.setUTCDate(date.getUTCDate() - (weekday === 6 ? 1 : 2));
  }
  return toDateKey(date);
}

function effectiveStart(settings: FinanceSettings, month: string) {
  return (settings.cycleMode === "pay_cycle" && settings.cycleStarts?.[month]) || regularCycleStart(settings, month);
}

export function offsetDate(value: string, days: number) {
  const date = toUtcDate(value);
  date.setUTCDate(date.getUTCDate() + days);
  return toDateKey(date);
}

export function getCycleForMonth(settings: FinanceSettings, month: string) {
  const startDate = effectiveStart(settings, month);
  const endDate = offsetDate(effectiveStart(settings, shiftCycleMonth(month, 1)), -1);
  const format = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  return { month, startDate, endDate, label: format.format(toUtcDate(startDate)) + " – " + format.format(toUtcDate(endDate)) };
}

export function getFinancialPeriod(settings: FinanceSettings, referenceDate = DEFAULT_REFERENCE_DATE) {
  let month = referenceDate.slice(0, 7);
  if (effectiveStart(settings, month) > referenceDate) month = shiftCycleMonth(month, -1);
  while (month < "9999-12" && effectiveStart(settings, shiftCycleMonth(month, 1)) <= referenceDate) month = shiftCycleMonth(month, 1);
  return getCycleForMonth(settings, month);
}

export function getAdjacentFinancialPeriod(settings: FinanceSettings, range: PeriodRange, direction: -1 | 1) {
  const pivot = direction === 1 ? range.endDate : range.startDate;
  return getFinancialPeriod(settings, offsetDate(pivot, direction));
}

export function getCycleNavigation(data: FinanceData, selected?: string | null, referenceDate = data.referenceDate) {
  const activeRange = getFinancialPeriod(data.settings, referenceDate);
  let range = activeRange;
  if (selected && /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(selected)) {
    range = getCycleForMonth(data.settings, selected);
  } else if (selected && /^\d{4}-\d{2}-\d{2}$/.test(selected) && Number.isFinite(toUtcDate(selected).getTime()) && toDateKey(toUtcDate(selected)) === selected) {
    range = getFinancialPeriod(data.settings, selected);
  }
  return { activeRange, range,
    previousRange: getCycleForMonth(data.settings, shiftCycleMonth(range.month, -1)),
    nextRange: getCycleForMonth(data.settings, shiftCycleMonth(range.month, 1)),
  };
}

export function isDateInRange(date: string, range: PeriodRange | BudgetCycle) { return date >= range.startDate && date <= range.endDate; }

export const initialFinanceData: FinanceData = {
  // Legacy fixture for domain checks only. Runtime data comes from Supabase.
  referenceDate: "2026-11-09",
  accounts: [
    { id: "main", name: "Main Account", type: "asset", subtype: "bank", openingBalance: 0, icon: "landmark", color: "emerald" },
    { id: "spending", name: "Spending Account", type: "asset", subtype: "bank", openingBalance: 0, icon: "bank-card", color: "violet" },
    { id: "transport", name: "Transport Account", type: "asset", subtype: "bank", openingBalance: 0, icon: "car", color: "amber" },
    { id: "investment", name: "Investment Account", type: "asset", subtype: "investment", openingBalance: 0, icon: "chart", color: "emerald" },
    { id: "cash", name: "Cash Wallet", type: "asset", subtype: "cash", openingBalance: 0, icon: "wallet", color: "blue" },
  ],
  categories: [
    { id: "salary", name: "Salary", type: "income", icon: "briefcase", color: "emerald", isDefault: true, defaultAccountId: "main" },
    { id: "food", name: "Food & Drink", type: "expense", icon: "utensils", color: "rose", isDefault: true, defaultAccountId: "spending" },
    { id: "transport", name: "Transport", type: "expense", icon: "car", color: "blue", isDefault: true, defaultAccountId: "spending" },
    { id: "groceries", name: "Groceries", type: "expense", icon: "shopping-cart", color: "emerald", isDefault: true, defaultAccountId: "spending" },
    { id: "bills", name: "Bills", type: "expense", icon: "receipt", color: "blue", isDefault: true, defaultAccountId: "spending" },
    { id: "health", name: "Health", type: "expense", icon: "heart", color: "rose", isDefault: true, defaultAccountId: "spending" },
    { id: "shopping", name: "Shopping", type: "expense", icon: "shopping-bag", color: "violet", isDefault: true, defaultAccountId: "spending" },
    { id: "reksa", name: "Mutual Fund", type: "investment", icon: "chart", color: "emerald", isDefault: true, defaultFundingAccountId: "main", defaultInvestmentAccountId: "investment" },
  ],
  transactions: [],
  budgets: [
    { categoryId: "food", allocatedAmount: 0 },
    { categoryId: "transport", allocatedAmount: 0 },
    { categoryId: "groceries", allocatedAmount: 0 },
    { categoryId: "bills", allocatedAmount: 0 },
  ],
  budgetCycle: getSalaryCycle("2026-11-01"),
  budgetReallocations: [],
  debts: [],
  personalAssets: [],
  settings: { cycleMode: "calendar_month", payday: 25, isConfigured: false },
};

export function getAccountBalances(data: FinanceData): AccountWithBalance[] {
  return data.accounts.map((account) => ({
    ...account,
    currentBalance: account.openingBalance + data.transactions.flatMap((transaction) => transaction.entries)
      .filter((entry) => entry.accountId === account.id)
      .reduce((sum, entry) => sum + entry.signedAmount, 0),
  }));
}

export function getAccountBalancesAt(data: FinanceData, endDate: string): AccountWithBalance[] {
  return data.accounts.map((account) => ({ ...account, currentBalance: account.openingBalance + data.transactions.filter((transaction) => transaction.date <= endDate).flatMap((transaction) => transaction.entries).filter((entry) => entry.accountId === account.id).reduce((sum, entry) => sum + entry.signedAmount, 0) }));
}

export function getLiabilityBalancesAt(data: FinanceData, endDate: string) {
  return getAccountBalancesAt(data, endDate).filter((account) => account.type === "liability" && !account.isGroup);
}

export function getNetWorthAt(data: FinanceData, endDate: string) {
  const balances = getAccountBalancesAt(data, endDate);
  return balances.filter((account) => account.type === "asset" && !account.isGroup).reduce((sum, account) => sum + account.currentBalance, 0) - balances.filter((account) => account.type === "liability" && !account.isGroup).reduce((sum, account) => sum + account.currentBalance, 0);
}

export function getPersonalAssetSummary(data: FinanceData): PersonalAssetSummary {
  const active = data.personalAssets.filter((asset) => asset.status === "active");
  const liquidPhysical = active.filter((asset) => asset.isLiquidatable).reduce((sum, asset) => sum + asset.marketValue, 0);
  const nonLiquidAssets = active.filter((asset) => !asset.isLiquidatable).reduce((sum, asset) => sum + asset.marketValue, 0);
  return {
    liquidAssets: liquidPhysical,
    nonLiquidAssets,
    physicalAssetTotal: liquidPhysical + nonLiquidAssets,
    liquidationCoverage: active.filter((asset) => asset.isLiquidatable).reduce((sum, asset) => sum + asset.liquidationValue, 0),
  };
}

function formatMonth(month: string) {
  const [year, value] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, value - 1, 1)));
}

function addMonths(month: string, offset: number) {
  const [year, value] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, value - 1 + offset, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * A planning-only projection. It never posts future debt payments or changes account balances.
 * Each displayed month receives that month's recurring contribution and scheduled debt payment.
 */
export function getExitPlanProjection(data: FinanceData): ExitPlanProjectionMonth[] {
  const plan = data.exitPlan;
  if (!plan) return [];
  const balances = getAccountBalances(data);
  const linkedBalance = balances.filter((account) => account.type === "asset" && plan.accountIds.includes(account.id)).reduce((sum, account) => sum + account.currentBalance, 0);
  const openingFunds = plan.funds.reduce((sum, fund) => sum + fund.openingBalance, 0);
  const monthlyContribution = plan.funds.reduce((sum, fund) => sum + fund.monthlyContribution, 0);
  const debtStates = data.debts.map((debt) => ({
    outstanding: balances.find((account) => account.id === debt.accountId)?.currentBalance ?? 0,
    monthlyPayment: debt.monthlyPayment ?? 0,
  })).filter((debt) => debt.outstanding > 0);
  const overrides = new Map(plan.salaryOverrides.map((override) => [override.month, override.amount]));
  const liquidationCoverage = getPersonalAssetSummary(data).liquidationCoverage;
  const projection: ExitPlanProjectionMonth[] = [];
  let availableFunds = linkedBalance + openingFunds;
  for (let index = 0; index < plan.monthCount; index += 1) {
    const month = addMonths(plan.startMonth, index);
    availableFunds += monthlyContribution;
    const monthlyDebtPayment = debtStates.reduce((sum, debt) => {
      const payment = Math.min(debt.outstanding, debt.monthlyPayment);
      debt.outstanding -= payment;
      return sum + payment;
    }, 0);
    availableFunds -= monthlyDebtPayment;
    const debtOutstanding = debtStates.reduce((sum, debt) => sum + debt.outstanding, 0);
    const lastSalary = overrides.get(month) ?? plan.lastSalaryDefault;
    const exitCapital = availableFunds + lastSalary - debtOutstanding;
    projection.push({ month, label: formatMonth(month), fundBalance: availableFunds, monthlyDebtPayment, debtOutstanding, continueWorking: availableFunds, lastSalary, exitCapital, liquidationCoverage, potentialPosition: exitCapital + liquidationCoverage });
  }
  return projection;
}

// Existing plan and debt records use the usual weekend-adjusted payday as their storage key.
export function planStartMonth(settings: FinanceSettings, startDate: string) {
  return getFinancialPeriod({ ...settings, cycleStarts: undefined }, startDate).month;
}

export function getDefaultFinancialPlanEndCycle(settings: FinanceSettings, referenceDate: string) {
  const month = getFinancialPeriod(settings, referenceDate).month;
  return regularCycleStart(settings, month.slice(0, 4) + "-12");
}

/** Explicit targets are stable. Only unpaid amounts consume the live ledger balance. */
export function getDebtSchedule(data: FinanceData, debtId: string, balance: number, through?: string) {
  const active = getFinancialPeriod(data.settings, data.referenceDate).month;
  const targets = new Map<string, number>();
  const paid = new Map<string, number>();
  for (const row of data.debtPaymentPlans ?? []) {
    if (row.debtId === debtId) targets.set(planStartMonth(data.settings, row.cycleStartDate), row.amount);
  }
  for (const tx of data.transactions) {
    if (tx.debtId !== debtId || tx.type !== "transfer" || tx.debtActivity === "borrow") continue;
    const month = getFinancialPeriod(data.settings, tx.date).month;
    paid.set(month, (paid.get(month) ?? 0) + tx.amount);
  }
  const rows = new Map<string, { target: number; paid: number; unpaid: number }>();
  let remaining = Math.max(0, balance);
  const deferred: number[] = [];
  let installment = 0;
  const months = [...targets.keys()].sort();
  const last = months.at(-1);
  for (const month of months) {
    const target = targets.get(month)!;
    const actual = paid.get(month) ?? 0;
    const unpaid = month < active ? 0 : Math.min(remaining, Math.max(0, target - actual));
    remaining -= unpaid;
    if (month < active && actual < target) deferred.push(target - actual);
    if (target > 0) installment = target;
    rows.set(month, { target, paid: actual, unpaid });
  }
  if (last && installment && last < "9999-12") {
    // Each closed tail cycle sends its own unpaid installment to the back. A smaller
    // final installment already promised for an intervening month keeps its place.
    let head = 0;
    let month = shiftCycleMonth(last, 1);
    while (head < deferred.length && deferred[head] > 0 && (!through || month <= through)) {
      const actual = paid.get(month) ?? 0;
      const target = Math.min(deferred[head], installment);
      deferred[head] -= target;
      if (!deferred[head]) head++;
      const gap = Math.max(0, target - actual);
      const unpaid = month < active ? 0 : Math.min(remaining, gap);
      if (month >= active && !remaining && !actual) break;
      rows.set(month, { target: month < active ? target : Math.min(target, actual + unpaid), paid: actual, unpaid });
      remaining -= unpaid;
      if (month < active && gap > 0) deferred.push(gap);
      if (month === "9999-12") break;
      month = shiftCycleMonth(month, 1);
    }
  }
  for (const [month, actual] of paid) {
    if (!rows.has(month)) rows.set(month, { target: 0, paid: actual, unpaid: 0 });
  }
  return rows;
}

export function getSuggestedDebtPayment(data: FinanceData, debtId: string, date: string, outstanding: number) {
  if (!date || !debtId || outstanding <= 0) return 0;
  const month = getFinancialPeriod(data.settings, date).month;
  return getDebtSchedule(data, debtId, outstanding, month).get(month)?.unpaid ?? 0;
}

export function annualFinancialPlan(data: FinanceData, year: number) {
  if (data.financialPlans) return data.financialPlans.find(plan => plan.year === year);
  const legacy = data.financialPlan;
  return legacy && Number(planStartMonth(data.settings, legacy.startCycleDate).slice(0, 4)) === year ? legacy : undefined;
}

export function getFinancialPlanCycleSummaries(data: FinanceData, year = Number(getFinancialPeriod(data.settings, data.referenceDate).month.slice(0, 4))): FinancialPlanCycleSummary[] {
  if (data.settings.cycleMode !== "pay_cycle") return [];
  const plan = annualFinancialPlan(data, year);
  const firstMonth = plan ? planStartMonth(data.settings, plan.startCycleDate) : String(year) + "-01";
  const overrides = new Map(plan?.cycleOverrides.map(item => [item.cycleStartDate, item]));
  const balances = getAccountBalances(data);
  const schedules = new Map(data.debts.map(debt => [debt.id, getDebtSchedule(data, debt.id,
    balances.find(account => account.id === debt.accountId)?.currentBalance ?? 0, year + "-12")]));
  const months = Array.from({ length: 12 }, (_, i) => String(year).padStart(4, "0") + "-" + String(i + 1).padStart(2, "0"));
  return months.filter(month => month >= firstMonth || [...schedules.values()].some(schedule => {
    const row = schedule.get(month);
    return row && (row.paid > 0 || row.unpaid > 0);
  })).map(month => {
    const range = getCycleForMonth(data.settings, month);
    const storageKey = regularCycleStart(data.settings, month);
    const override = overrides.get(storageKey);
    const cyclePlan = month >= firstMonth ? plan : undefined;
    const expectedIncome = override?.expectedIncome ?? cyclePlan?.expectedIncome ?? 0;
    const actualIncome = data.transactions.filter((transaction) => transaction.type === "income" && plan && transaction.categoryId === plan.incomeCategoryId && isDateInRange(transaction.date, range)).reduce((sum, transaction) => sum + transaction.amount, 0);
    const itemOverrides = new Map((override?.itemOverrides ?? []).map((item) => [item.itemId, item]));
    const bills = (cyclePlan?.items ?? []).filter(item => !item.overrideOnly || itemOverrides.has(item.id)).map((item) => {
      const itemOverride = itemOverrides.get(item.id);
      return { item, amount: itemOverride?.isExcluded ? 0 : itemOverride?.amount ?? item.amount, isOverridden: Boolean(itemOverride) };
    });
    const debtPayments = data.debts.map((debt) => {
      const row = schedules.get(debt.id)?.get(month);
      const actualAmount = row?.paid ?? 0;
      const unpaidAmount = row?.unpaid ?? 0;
      return { debt, plannedAmount: row?.target ?? 0, actualAmount, unpaidAmount, amount: actualAmount + unpaidAmount,
        source: actualAmount > 0 ? "actual" as const : "planned" as const };
    }).filter((item) => item.amount > 0);
    const billTotal = bills.reduce((sum, item) => sum + item.amount, 0);
    const debtTotal = debtPayments.reduce((sum, item) => sum + item.amount, 0);
    const income = actualIncome > 0 ? actualIncome : expectedIncome;
    const borrowedFunds = data.transactions.filter((transaction) => transaction.type === "transfer" && transaction.debtActivity === "borrow" && isDateInRange(transaction.date, range)).reduce((sum, transaction) => sum + transaction.amount, 0);
    const availableFunds = income + borrowedFunds;
    return { storageKey, range, expectedIncome, actualIncome, income, incomeSource: actualIncome > 0 ? "actual" : "expected", borrowedFunds, availableFunds, bills, billTotal, debtPayments, debtTotal, outgoingTotal: billTotal + debtTotal, remaining: availableFunds - billTotal - debtTotal };
  });
}

/**
 * Contract Exit Plan deliberately projects one salary only per exit scenario.
 * Current Savings is a live baseline; later cycles add the user’s target, never
 * the previous cycle's realised saving amount.
 */
export function getContractExitProjection(data: FinanceData): ContractExitProjectionCycle[] {
  const plan = data.contractExitPlan;
  if (!plan || data.settings.cycleMode !== "pay_cycle") return [];
  const active = getFinancialPeriod(data.settings, data.referenceDate ?? toDateKey(new Date()));
  const contractCycle = getFinancialPeriod(data.settings, plan.contractEndDate);
  const lastMonth = contractCycle.startDate === plan.contractEndDate ? contractCycle.month : shiftCycleMonth(contractCycle.month, 1);
  const months: string[] = [];
  for (let month = active.month < lastMonth ? active.month : lastMonth; month <= lastMonth; month = shiftCycleMonth(month, 1)) {
    months.push(month);
    if (month === lastMonth) break;
  }
  const balances = getAccountBalances(data);
  const savingsNow = balances.filter((account) => account.type === "asset" && !account.isGroup && account.financialGroup === "savings").reduce((sum, account) => sum + account.currentBalance, 0);
  const debtState = new Map(data.debts.map((debt) => [debt.id, Math.max(0, balances.find((account) => account.id === debt.accountId)?.currentBalance ?? 0)]));
  const schedules = new Map(data.debts.map(debt => [debt.id, getDebtSchedule(data, debt.id, debtState.get(debt.id) ?? 0, lastMonth)]));
  const salaryCategoryIds = new Set(data.categories.filter((category) => category.type === "income" && category.name.trim().toLocaleLowerCase() === "salary").map((category) => category.id));
  const savingOverrides = new Map((plan.savingOverrides ?? []).map((override) => [override.cycleStartDate, override.amount]));
  let savingsBalance = savingsNow;
  let bpjsBalance = plan.bpjsOpeningBalance;
  return months.map((month, index) => {
    const range = getCycleForMonth(data.settings, month);
    const actualSalary = data.transactions.filter((transaction) => transaction.type === "income" && salaryCategoryIds.has(transaction.categoryId ?? "") && isDateInRange(transaction.date, range)).reduce((sum, transaction) => sum + transaction.amount, 0);
    let debtPayment = 0;
    const debtBreakdown: ContractExitProjectionCycle["debtBreakdown"] = [];
    for (const debt of data.debts) {
      const outstanding = debtState.get(debt.id) ?? 0;
      const row = schedules.get(debt.id)?.get(month);
      const paid = row?.paid ?? 0;
      if (outstanding <= 0 && paid <= 0) continue;
      const unpaid = row?.unpaid ?? 0;
      const payment = paid + unpaid;
      const afterPayment = outstanding - unpaid;
      debtState.set(debt.id, afterPayment);
      debtPayment += payment;
      debtBreakdown.push({ debtId: debt.id, name: debt.providerName, payment, outstanding: afterPayment });
    }
    const isCurrent = index === 0;
    const hasSavingOverride = savingOverrides.has(range.startDate);
    // Exit Plan is deliberately a manual what-if: even the current cycle can
    // receive a target for Savings that has not yet been transferred.
    const savingTarget = savingOverrides.get(range.startDate) ?? plan.expectedSaving;
    const savingContribution = savingTarget;
    savingsBalance += savingContribution;
    bpjsBalance += plan.bpjsContribution;
    const salary = actualSalary > 0 ? actualSalary : plan.expectedSalary;
    const debtOutstanding = [...debtState.values()].reduce((sum, amount) => sum + amount, 0);
    return {
      cycleStartDate: range.startDate, endDate: range.endDate, label: range.label,
      status: isCurrent ? "actual" : "projected", salary, salarySource: actualSalary > 0 ? "actual" : "expected",
      spendingAllowance: Math.max(0, salary - savingTarget - debtPayment), savingsBalance,
      savingTarget, savingTargetSource: hasSavingOverride ? "override" : "default", savingsContribution: savingContribution, bpjsBalance, debtPayment, debtOutstanding, debtBreakdown,
      exitBalance: savingsBalance + bpjsBalance + salary - debtOutstanding,
    };
  });
}

export function getDebtGroupSummaries(data: FinanceData): DebtGroupSummary[] {
  const balances = getAccountBalances(data);
  const types: DebtType[] = ["credit_card", "paylater", "personal_loan", "installment", "personal_debt"];
  return types.map((type) => {
    const debts = data.debts.filter((debt) => debt.type === type);
    return { type, debts, debtCount: debts.length, totalOutstanding: debts.reduce((total, debt) => total + (balances.find((account) => account.id === debt.accountId)?.currentBalance ?? 0), 0) };
  }).filter((group) => group.debtCount > 0);
}

export function getDebtDashboardSummary(data: FinanceData): DebtDashboardSummary {
  const balances = getAccountBalances(data);
  const active = data.debts.map((debt) => ({ debt, outstanding: balances.find((account) => account.id === debt.accountId)?.currentBalance ?? 0 })).filter((item) => item.outstanding > 0);
  const payments = data.transactions.filter((transaction) => transaction.type === "transfer" && Boolean(transaction.debtId) && transaction.debtActivity !== "borrow");
  const totalOutstanding = active.reduce((total, item) => total + item.outstanding, 0);
  const totalPaid = payments.reduce((total, transaction) => total + transaction.amount, 0);
  const cycle = getFinancialPeriod(data.settings, data.referenceDate);
  const paidThisCycle = payments.filter((transaction) => isDateInRange(transaction.date, cycle)).reduce((total, transaction) => total + transaction.amount, 0);
  const nextDebt = active.filter((item) => item.debt.dueDate).sort((a, b) => (a.debt.dueDate ?? "").localeCompare(b.debt.dueDate ?? ""))[0];
  return {
    totalOutstanding,
    remainingPlannedThisCycle: active.reduce((sum, item) => sum + (getDebtSchedule(data, item.debt.id, item.outstanding, cycle.month).get(cycle.month)?.unpaid ?? 0), 0),
    totalMonthlyPayment: active.reduce((total, item) => total + (item.debt.monthlyPayment ?? 0), 0),
    activeDebtCount: active.length,
    paidThisCycle,
    payoffProgress: totalPaid + totalOutstanding > 0 ? Math.round((totalPaid / (totalPaid + totalOutstanding)) * 100) : 0,
    nextDebt,
  };
}

export function enrichTransaction(data: FinanceData, transaction: FinancialTransaction): EnrichedTransaction {
  return { ...transaction, category: data.categories.find((category) => category.id === transaction.categoryId) };
}

export function getTransactions(data: FinanceData): EnrichedTransaction[] {
  return [...data.transactions].sort((a, b) => b.date.localeCompare(a.date)).map((transaction) => enrichTransaction(data, transaction));
}

export function getPeriodTransactions(data: FinanceData, range: PeriodRange): EnrichedTransaction[] {
  return getTransactions(data).filter((transaction) => isDateInRange(transaction.date, range));
}

export function getDailyExpenses(transactions: FinancialTransaction[], date: string, range: PeriodRange) {
  if (!isDateInRange(date, range)) return null;
  return transactions.reduce((sum, transaction) =>
    transaction.type === "expense" && transaction.date === date ? sum + transaction.amount : sum, 0);
}

export function getPeriodSummary(data: FinanceData, range: PeriodRange): PeriodSummary {
  const transactions = getPeriodTransactions(data, range);
  const incomeTotal = transactions.filter((transaction) => transaction.type === "income").reduce((sum, transaction) => sum + transaction.amount, 0);
  const expenseTransactions = transactions.filter((transaction) => transaction.type === "expense");
  const expenseTotal = expenseTransactions.reduce((sum, transaction) => sum + transaction.amount, 0);
  const debtPayments = transactions.filter((transaction) => transaction.type === "transfer" && transaction.debtId && transaction.debtActivity !== "borrow").reduce((sum, transaction) => sum + transaction.amount, 0);
  const borrowingProceeds = transactions.filter((transaction) => transaction.type === "transfer" && transaction.debtActivity === "borrow").reduce((sum, transaction) => sum + transaction.amount, 0);
  const investmentPurchases = transactions.filter((transaction) => transaction.type === "investment" && transaction.investmentActivity === "buy").reduce((sum, transaction) => sum + transaction.amount, 0);
  // Selling or redeeming an investment is not income and must not reduce the
  // displayed spending total, but it does put cash back into the period.
  const investmentProceeds = transactions.filter((transaction) => transaction.type === "investment" && (transaction.investmentActivity === "sell" || transaction.investmentActivity === "redemption")).reduce((sum, transaction) => sum + transaction.amount, 0);
  const spendingTotal = expenseTotal + debtPayments + investmentPurchases;
  const savingsAccountIds = new Set(data.accounts.filter((account) => account.type === "asset" && !account.isGroup && account.financialGroup === "savings").map((account) => account.id));
  const cashAccountIds = new Set(data.accounts.filter((account) => account.type === "asset" && !account.isGroup && account.subtype !== "investment" && account.financialGroup !== "savings").map((account) => account.id));
  const savingsAllocationTotal = transactions.reduce((sum, transaction) => {
    if (transaction.type !== "transfer" || transaction.debtId) return sum;
    if (transaction.destinationAccountId && savingsAccountIds.has(transaction.destinationAccountId) && transaction.sourceAccountId && cashAccountIds.has(transaction.sourceAccountId)) return sum + transaction.amount;
    if (transaction.sourceAccountId && savingsAccountIds.has(transaction.sourceAccountId) && transaction.destinationAccountId && cashAccountIds.has(transaction.destinationAccountId)) return sum - transaction.amount;
    return sum;
  }, 0);
  const balances = getAccountBalancesAt(data, range.endDate);
  const personalAssets = getPersonalAssetSummary(data);
  const financialAssets = balances.filter((account) => account.type === "asset" && !account.isGroup).reduce((sum, account) => sum + account.currentBalance, 0);
  const liabilities = balances.filter((account) => account.type === "liability" && !account.isGroup).reduce((sum, account) => sum + account.currentBalance, 0);
  const expenseByCategory = data.categories.map((category) => ({ category, amount: expenseTransactions.filter((transaction) => transaction.categoryId === category.id).reduce((sum, transaction) => sum + transaction.amount, 0) })).filter((item) => item.amount > 0).sort((a, b) => b.amount - a.amount);
  return { range, incomeTotal, expenseTotal, debtPayments, borrowingProceeds, investmentPurchases, investmentProceeds, spendingTotal, savingsAllocationTotal, netChange: incomeTotal + borrowingProceeds - spendingTotal + investmentProceeds, assetTotal: financialAssets + personalAssets.physicalAssetTotal, liquidAssetTotal: financialAssets + personalAssets.liquidAssets, nonLiquidAssetTotal: personalAssets.nonLiquidAssets, physicalAssetTotal: personalAssets.physicalAssetTotal, liabilityTotal: liabilities, netWorth: financialAssets + personalAssets.physicalAssetTotal - liabilities, expenseByCategory, recentTransactions: transactions.slice(0, 4) };
}

export function getBudgetSummaries(data: FinanceData): BudgetSummary[] {
  const activeCycle = getFinancialPeriod(data.settings, data.referenceDate);
  return data.categories.filter((category) => category.type === "expense" || data.transactions.some(transaction => transaction.type === "expense" && transaction.categoryId === category.id && isDateInRange(transaction.date, activeCycle))).map((category) => {
    const initialAllocatedAmount = data.budgets.find((budget) => budget.categoryId === category.id)?.allocatedAmount ?? 0;
    const incoming = data.budgetReallocations.filter((item) => item.toCategoryId === category.id).reduce((sum, item) => sum + item.amount, 0);
    const outgoing = data.budgetReallocations.filter((item) => item.fromCategoryId === category.id).reduce((sum, item) => sum + item.amount, 0);
    const allocatedAmount = initialAllocatedAmount + incoming - outgoing;
    const spentAmount = data.transactions.filter((transaction) => transaction.type === "expense" && transaction.categoryId === category.id && isDateInRange(transaction.date, activeCycle)).reduce((sum, transaction) => sum + transaction.amount, 0);
    return { categoryId: category.id, category, initialAllocatedAmount, allocatedAmount, spentAmount, remainingAmount: allocatedAmount - spentAmount, isUnbudgeted: initialAllocatedAmount === 0 && incoming === 0 };
  });
}

export function getWeeklyBudgetGuides(data: FinanceData, categoryId: string): WeeklyBudgetGuide[] {
  const summary = getBudgetSummaries(data).find((item) => item.categoryId === categoryId);
  if (!summary) return [];
  const activeCycle = getFinancialPeriod(data.settings, data.referenceDate);
  const cycleStart = toUtcDate(activeCycle.startDate);
  const cycleEnd = toUtcDate(activeCycle.endDate);
  const totalDays = Math.round((cycleEnd.getTime() - cycleStart.getTime()) / DAY_MS) + 1;
  const guides: WeeklyBudgetGuide[] = [];
  let current = new Date(cycleStart);
  let carryIn = 0;
  let distributed = 0;
  while (current <= cycleEnd) {
    const end = new Date(Math.min(current.getTime() + 6 * DAY_MS, cycleEnd.getTime()));
    const days = Math.round((end.getTime() - current.getTime()) / DAY_MS) + 1;
    const isLast = end.getTime() === cycleEnd.getTime();
    const allocation = isLast ? summary.allocatedAmount - distributed : Math.floor((summary.allocatedAmount * days) / totalDays);
    distributed += allocation;
    const startDate = toDateKey(current);
    const endDate = toDateKey(end);
    const spentAmount = data.transactions.filter((transaction) => transaction.type === "expense" && transaction.categoryId === categoryId && transaction.date >= startDate && transaction.date <= endDate).reduce((sum, transaction) => sum + transaction.amount, 0);
    const carryOut = carryIn + allocation - spentAmount;
    guides.push({ startDate, endDate, allocation, spentAmount, carryIn, carryOut });
    carryIn = carryOut;
    current = new Date(end.getTime() + DAY_MS);
  }
  return guides;
}

export function getDashboardSummary(data: FinanceData): DashboardSummary {
  const allAccounts = getAccountBalances(data);
  const period = getPeriodSummary(data, getFinancialPeriod(data.settings, data.referenceDate));
  return {
    cycleLabel: period.range.label,
    assetTotal: period.assetTotal,
    liabilityTotal: period.liabilityTotal,
    netWorth: period.netWorth,
    incomeTotal: period.incomeTotal,
    expenseTotal: period.expenseTotal,
    remaining: period.netChange - period.savingsAllocationTotal,
    accounts: allAccounts.filter((account) => account.type === "asset" && !account.isGroup),
    budgets: getBudgetSummaries(data),
    recentTransactions: getTransactions(data).slice(0, 4),
    period,
  };
}

export function cloneInitialFinanceData(): FinanceData {
  return structuredClone(initialFinanceData);
}
