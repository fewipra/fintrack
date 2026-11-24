import type { AccountWithBalance, BudgetCycle, BudgetSummary, ContractExitProjectionCycle, DashboardSummary, DebtDashboardSummary, DebtGroupSummary, DebtType, EnrichedTransaction, ExitPlanProjectionMonth, FinanceData, FinancialPlanCycleSummary, FinancialTransaction, FinanceSettings, PersonalAssetSummary, PeriodRange, PeriodSummary, WeeklyBudgetGuide } from "@/lib/finance/types";

const DAY_MS = 86_400_000;

function toUtcDate(value: string) { return new Date(`${value}T00:00:00Z`); }
function toDateKey(value: Date) { return value.toISOString().slice(0, 10); }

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

function monthEnd(year: number, month: number) { return new Date(Date.UTC(year, month + 1, 0)); }

const DEFAULT_REFERENCE_DATE = "1970-01-01";

export function getFinancialPeriod(settings: FinanceSettings, referenceDate = DEFAULT_REFERENCE_DATE): PeriodRange {
  const reference = toUtcDate(referenceDate);
  if (settings.cycleMode === "calendar_month") {
    const start = new Date(Date.UTC(reference.getUTCFullYear(), reference.getUTCMonth(), 1));
    const end = monthEnd(reference.getUTCFullYear(), reference.getUTCMonth());
    const format = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
    return { startDate: toDateKey(start), endDate: toDateKey(end), label: `${format.format(start)} – ${format.format(end)}` };
  }
  const payday = Math.min(Math.max(settings.payday ?? 25, 1), 28);
  const getStart = (year: number, month: number) => {
    const date = new Date(Date.UTC(year, month, payday));
    const weekday = date.getUTCDay();
    if (weekday === 6) date.setUTCDate(date.getUTCDate() - 1);
    if (weekday === 0) date.setUTCDate(date.getUTCDate() - 2);
    return date;
  };
  // Weekend adjustment for payday 1 can move the start to the preceding month.
  const candidates = [-1, 0, 1].map(offset => {
    const nominal = new Date(Date.UTC(reference.getUTCFullYear(), reference.getUTCMonth() + offset, 1));
    return { nominal, start: getStart(nominal.getUTCFullYear(), nominal.getUTCMonth()) };
  }).filter(candidate => candidate.start <= reference).sort((a,b) => b.start.getTime()-a.start.getTime());
  const { start, nominal } = candidates[0];
  const nextStart = getStart(nominal.getUTCFullYear(), nominal.getUTCMonth() + 1);
  const end = new Date(nextStart); end.setUTCDate(end.getUTCDate() - 1);
  return { startDate: toDateKey(start), endDate: toDateKey(end), label: formatCycleLabel({ startDate: toDateKey(start), endDate: toDateKey(end) }) };
}

export function getAdjacentFinancialPeriod(settings: FinanceSettings, range: PeriodRange, direction: -1 | 1) {
  const pivot = toUtcDate(direction === 1 ? range.endDate : range.startDate);
  pivot.setUTCDate(pivot.getUTCDate() + direction);
  return getFinancialPeriod(settings, toDateKey(pivot));
}

export type CycleNavigation = {
  activeRange: PeriodRange;
  range: PeriodRange;
  previousRange?: PeriodRange;
  nextRange?: PeriodRange;
};

/** Resolves a safe, bounded reporting period for the Dashboard and Activity URL. */
export function getCycleNavigation(data: FinanceData, requestedCycleStart?: string | null): CycleNavigation {
  const activeRange = getFinancialPeriod(data.settings, data.referenceDate);
  const isDateKey = Boolean(requestedCycleStart && /^\d{4}-\d{2}-\d{2}$/.test(requestedCycleStart) && !Number.isNaN(Date.parse(`${requestedCycleStart}T00:00:00Z`)));
  const firstActivity = data.transactions.map((transaction) => transaction.date).sort()[0];
  const lowerReference = [firstActivity, data.financialPlan?.startCycleDate, activeRange.startDate].filter(Boolean).sort()[0] ?? activeRange.startDate;
  const lowerRange = getFinancialPeriod(data.settings, lowerReference);
  const planEndRange = data.financialPlan ? getFinancialPeriod(data.settings, data.financialPlan.endCycleDate) : undefined;
  const defaultUpperRange = getAdjacentFinancialPeriod(data.settings, activeRange, 1);
  const upperRange = planEndRange && planEndRange.startDate >= activeRange.startDate ? planEndRange : defaultUpperRange;
  let range = isDateKey ? getFinancialPeriod(data.settings, requestedCycleStart!) : activeRange;
  if (range.startDate < lowerRange.startDate) range = lowerRange;
  if (range.startDate > upperRange.startDate) range = upperRange;
  const previousRange = range.startDate > lowerRange.startDate ? getAdjacentFinancialPeriod(data.settings, range, -1) : undefined;
  const nextRange = range.startDate < upperRange.startDate ? getAdjacentFinancialPeriod(data.settings, range, 1) : undefined;
  return { activeRange, range, previousRange, nextRange };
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

function cycleStartForMonth(year: number, month: number, payday: number) {
  const start = new Date(Date.UTC(year, month, payday));
  if (start.getUTCDay() === 6) start.setUTCDate(start.getUTCDate() - 1);
  if (start.getUTCDay() === 0) start.setUTCDate(start.getUTCDate() - 2);
  return start;
}

function cycleFromStart(start: Date, payday: number): PeriodRange {
  const next = cycleStartForMonth(start.getUTCFullYear(), start.getUTCMonth() + 1, payday);
  const end = new Date(next); end.setUTCDate(end.getUTCDate() - 1);
  return { startDate: toDateKey(start), endDate: toDateKey(end), label: formatCycleLabel({ startDate: toDateKey(start), endDate: toDateKey(end) }) };
}

export function getDefaultFinancialPlanEndCycle(settings: FinanceSettings, referenceDate: string) {
  if (settings.cycleMode !== "pay_cycle") return "";
  const payday = Math.min(Math.max(settings.payday ?? 25, 1), 28);
  const deadline = new Date(Date.UTC(toUtcDate(referenceDate).getUTCFullYear(), 11, 31));
  let current = toUtcDate(getFinancialPeriod(settings, referenceDate).startDate);
  while (true) {
    const next = cycleStartForMonth(current.getUTCFullYear(), current.getUTCMonth() + 1, payday);
    if (next > deadline) return toDateKey(current);
    current = next;
  }
}

export function getFinancialPlanCycleSummaries(data: FinanceData): FinancialPlanCycleSummary[] {
  const plan = data.financialPlan;
  if (!plan || data.settings.cycleMode !== "pay_cycle") return [];
  const payday = Math.min(Math.max(data.settings.payday ?? 25, 1), 28);
  const overrides = new Map(plan.cycleOverrides.map((item) => [item.cycleStartDate, item]));
  const debtPlans = new Map((data.debtPaymentPlans ?? []).map((item) => [`${item.debtId}:${item.cycleStartDate}`, item.amount]));
  const ranges: PeriodRange[] = [];
  let start = toUtcDate(plan.startCycleDate);
  const end = toUtcDate(plan.endCycleDate);
  while (start <= end) {
    ranges.push(cycleFromStart(start, payday));
    start = cycleStartForMonth(start.getUTCFullYear(), start.getUTCMonth() + 1, payday);
  }
  return ranges.map((range) => {
    const override = overrides.get(range.startDate);
    const expectedIncome = override?.expectedIncome ?? plan.expectedIncome;
    const actualIncome = data.transactions.filter((transaction) => transaction.type === "income" && transaction.categoryId === plan.incomeCategoryId && isDateInRange(transaction.date, range)).reduce((sum, transaction) => sum + transaction.amount, 0);
    const itemOverrides = new Map((override?.itemOverrides ?? []).map((item) => [item.itemId, item]));
    const bills = plan.items.map((item) => {
      const itemOverride = itemOverrides.get(item.id);
      return { item, amount: itemOverride?.isExcluded ? 0 : itemOverride?.amount ?? item.amount, isOverridden: Boolean(itemOverride) };
    });
    const debtPayments = data.debts.map((debt) => {
      const plannedAmount = debtPlans.get(`${debt.id}:${range.startDate}`) ?? 0;
      const actualAmount = data.transactions.filter((transaction) => transaction.type === "transfer" && transaction.debtId === debt.id && isDateInRange(transaction.date, range)).reduce((sum, transaction) => sum + transaction.amount, 0);
      return { debt, plannedAmount, actualAmount, amount: actualAmount > 0 ? actualAmount : plannedAmount, source: actualAmount > 0 ? "actual" as const : "planned" as const };
    }).filter((item) => item.amount > 0);
    const billTotal = bills.reduce((sum, item) => sum + item.amount, 0);
    const debtTotal = debtPayments.reduce((sum, item) => sum + item.amount, 0);
    const income = actualIncome > 0 ? actualIncome : expectedIncome;
    return { range, expectedIncome, actualIncome, income, incomeSource: actualIncome > 0 ? "actual" : "expected", bills, billTotal, debtPayments, debtTotal, outgoingTotal: billTotal + debtTotal, remaining: income - billTotal - debtTotal };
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
  const payday = Math.min(Math.max(data.settings.payday ?? 25, 1), 28);
  const reference = data.referenceDate ?? toDateKey(new Date());
  const active = getFinancialPeriod(data.settings, reference);
  const activeStart = toUtcDate(active.startDate);
  const contractDate = toUtcDate(plan.contractEndDate);
  const starts: Date[] = [];
  // A contract ending before this month's payday receives that month's final
  // salary. Example: contract ends 7 Sep, payday 24 Sep => final scenario 24 Sep.
  // Only an end date after the adjusted payday moves the final salary to next month.
  let finalStart = cycleStartForMonth(contractDate.getUTCFullYear(), contractDate.getUTCMonth(), payday);
  if (finalStart < contractDate) finalStart = cycleStartForMonth(contractDate.getUTCFullYear(), contractDate.getUTCMonth() + 1, payday);
  let start = activeStart <= finalStart ? new Date(activeStart) : new Date(finalStart);
  while (start <= finalStart) {
    starts.push(new Date(start));
    start = cycleStartForMonth(start.getUTCFullYear(), start.getUTCMonth() + 1, payday);
  }
  const balances = getAccountBalances(data);
  const savingsNow = balances.filter((account) => account.type === "asset" && !account.isGroup && account.financialGroup === "savings").reduce((sum, account) => sum + account.currentBalance, 0);
  const debtState = new Map(data.debts.map((debt) => [debt.id, Math.max(0, balances.find((account) => account.id === debt.accountId)?.currentBalance ?? 0)]));
  const debtPlans = new Map((data.debtPaymentPlans ?? []).map((item) => [`${item.debtId}:${item.cycleStartDate}`, item.amount]));
  const salaryCategoryIds = new Set(data.categories.filter((category) => category.type === "income" && category.name.trim().toLocaleLowerCase() === "salary").map((category) => category.id));
  let savingsBalance = savingsNow;
  let bpjsBalance = plan.bpjsOpeningBalance;
  return starts.map((cycleStart, index) => {
    const range = cycleFromStart(cycleStart, payday);
    const actualSalary = data.transactions.filter((transaction) => transaction.type === "income" && salaryCategoryIds.has(transaction.categoryId ?? "") && isDateInRange(transaction.date, range)).reduce((sum, transaction) => sum + transaction.amount, 0);
    const actualDebtPayment = data.transactions.filter((transaction) => transaction.type === "transfer" && Boolean(transaction.debtId) && isDateInRange(transaction.date, range));
    let debtPayment = 0;
    const debtBreakdown: ContractExitProjectionCycle["debtBreakdown"] = [];
    for (const debt of data.debts) {
      const outstanding = debtState.get(debt.id) ?? 0;
      const paid = actualDebtPayment.filter((transaction) => transaction.debtId === debt.id).reduce((sum, transaction) => sum + transaction.amount, 0);
      // Exit Plan only uses the explicit cycle-by-cycle payment plan. The
      // optional monthly payment on Debt is a reminder, not a projection rule.
      const planned = debtPlans.get(`${debt.id}:${range.startDate}`) ?? 0;
      // The account balance is already live, including real payments that were
      // posted during this cycle. Count those payments in the cycle, but do not
      // subtract them from the balance a second time. This also keeps a debt
      // that was just paid off visible in its payoff cycle.
      if (outstanding <= 0 && paid <= 0) continue;
      const payment = paid > 0 ? paid : Math.min(outstanding, planned);
      const afterPayment = paid > 0 ? outstanding : Math.max(0, outstanding - payment);
      debtState.set(debt.id, afterPayment);
      debtPayment += payment;
      debtBreakdown.push({ debtId: debt.id, name: debt.providerName, payment, outstanding: afterPayment });
    }
    const isCurrent = index === 0;
    // Existing Savings is already live, so only future cycles add the expected saving.
    const savingContribution = isCurrent ? 0 : plan.expectedSaving;
    savingsBalance += savingContribution;
    bpjsBalance += plan.bpjsContribution;
    const salary = actualSalary > 0 ? actualSalary : plan.expectedSalary;
    const debtOutstanding = [...debtState.values()].reduce((sum, amount) => sum + amount, 0);
    return {
      cycleStartDate: range.startDate, endDate: range.endDate, label: range.label,
      status: isCurrent ? "actual" : "projected", salary, salarySource: actualSalary > 0 ? "actual" : "expected",
      spendingAllowance: Math.max(0, salary - plan.expectedSaving - debtPayment), savingsBalance,
      savingsContribution: savingContribution, bpjsBalance, debtPayment, debtOutstanding, debtBreakdown,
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
  const payments = data.transactions.filter((transaction) => transaction.type === "transfer" && Boolean(transaction.debtId));
  const totalOutstanding = active.reduce((total, item) => total + item.outstanding, 0);
  const totalPaid = payments.reduce((total, transaction) => total + transaction.amount, 0);
  const paidThisCycle = payments.filter((transaction) => isDateInRange(transaction.date, getFinancialPeriod(data.settings, data.referenceDate))).reduce((total, transaction) => total + transaction.amount, 0);
  const nextDebt = active.filter((item) => item.debt.dueDate).sort((a, b) => (a.debt.dueDate ?? "").localeCompare(b.debt.dueDate ?? ""))[0];
  return {
    totalOutstanding,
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

export function getPeriodSummary(data: FinanceData, range: PeriodRange): PeriodSummary {
  const transactions = getPeriodTransactions(data, range);
  const incomeTotal = transactions.filter((transaction) => transaction.type === "income").reduce((sum, transaction) => sum + transaction.amount, 0);
  const expenseTransactions = transactions.filter((transaction) => transaction.type === "expense");
  const expenseTotal = expenseTransactions.reduce((sum, transaction) => sum + transaction.amount, 0);
  const debtPayments = transactions.filter((transaction) => transaction.type === "transfer" && transaction.debtId).reduce((sum, transaction) => sum + transaction.amount, 0);
  const investmentPurchases = transactions.filter((transaction) => transaction.type === "investment" && transaction.investmentActivity === "buy").reduce((sum, transaction) => sum + transaction.amount, 0);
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
  return { range, incomeTotal, expenseTotal, debtPayments, investmentPurchases, spendingTotal, savingsAllocationTotal, netChange: incomeTotal - spendingTotal, assetTotal: financialAssets + personalAssets.physicalAssetTotal, liquidAssetTotal: financialAssets + personalAssets.liquidAssets, nonLiquidAssetTotal: personalAssets.nonLiquidAssets, physicalAssetTotal: personalAssets.physicalAssetTotal, liabilityTotal: liabilities, netWorth: financialAssets + personalAssets.physicalAssetTotal - liabilities, expenseByCategory, recentTransactions: transactions.slice(0, 4) };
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
    remaining: period.incomeTotal - period.spendingTotal - period.savingsAllocationTotal,
    accounts: allAccounts.filter((account) => account.type === "asset" && !account.isGroup),
    budgets: getBudgetSummaries(data),
    recentTransactions: getTransactions(data).slice(0, 4),
    period,
  };
}

export function cloneInitialFinanceData(): FinanceData {
  return structuredClone(initialFinanceData);
}
