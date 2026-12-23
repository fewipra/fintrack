export type AccountType = "asset" | "liability";
export type TransactionType = "income" | "expense" | "transfer" | "investment";
export type InvestmentActivity = "buy" | "sell" | "redemption";
export type DebtActivity = "borrow" | "payment";
export type AccountColor = "emerald" | "violet" | "amber" | "blue" | "rose";
export type AccountIcon = "landmark" | "wallet" | "car" | "chart" | "bank-card";
export type CategoryIcon = "utensils" | "car" | "shopping-cart" | "receipt" | "heart" | "shopping-bag" | "briefcase" | "chart";
export type DebtType = "credit_card" | "paylater" | "personal_loan" | "installment" | "personal_debt";
export type AccountSubtype = "bank" | "cash" | "savings" | "investment" | "other" | "custom" | "debt_group" | DebtType;
/** A system-owned grouping for operational financial accounts. */
export type FinancialAccountGroup = "cash_daily" | "savings" | "investment" | "other";
export type FinancialCycleMode = "calendar_month" | "pay_cycle";
export type PersonalAssetType = "vehicle" | "gadget" | "other";
export type PersonalAssetStatus = "active" | "disposed";

export type FinanceSettings = {
  cycleMode: FinancialCycleMode;
  payday?: number;
  /** Earlier pay dates, keyed by nominal YYYY-MM. */
  cycleStarts?: Record<string, string>;
  isConfigured: boolean;
};

export type OnboardingState = { step: 1 | 2 | 3 | 4 | 5; completed: boolean };

export type Account = {
  id: string;
  role?: string;
  /** Presentation-only parent account. It cannot receive a ledger posting. */
  parentAccountId?: string;
  isGroup?: boolean;
  /** Purpose determines where the account appears and whether Exit Plan includes it. */
  financialGroup?: FinancialAccountGroup;
  name: string;
  type: AccountType;
  subtype: AccountSubtype;
  openingBalance: number;
  icon: AccountIcon;
  color: AccountColor;
};

export type AccountDraft = {
  name: string;
  type: AccountType;
  subtype: AccountSubtype;
  openingBalance: number;
  icon: AccountIcon;
  color: AccountColor;
  financialGroup?: FinancialAccountGroup;
};

export type Category = {
  id: string;
  name: string;
  type: "income" | "expense" | "investment";
  icon: CategoryIcon;
  color: AccountColor;
  /** Identifies seeded categories; all category fields remain customizable. */
  isDefault: boolean;
  /** Archived categories remain attached to historical transactions but are hidden from new entry forms. */
  isArchived?: boolean;
  /** Source account (expense) or destination account (income) prefilled in the form. */
  defaultAccountId?: string;
  /** Account pair used by investment categories. */
  defaultFundingAccountId?: string;
  defaultInvestmentAccountId?: string;
};

export type CategoryDraft = {
  name: string;
  type: Category["type"];
  icon: CategoryIcon;
  color: AccountColor;
  defaultAccountId?: string;
  defaultFundingAccountId?: string;
  defaultInvestmentAccountId?: string;
};

export type TransactionEntry = { accountId: string; signedAmount: number };

export type FinancialTransaction = {
  id: string;
  type: TransactionType;
  amount: number;
  date: string;
  note?: string;
  categoryId?: string;
  debtId?: string;
  debtActivity?: DebtActivity;
  investmentActivity?: InvestmentActivity;
  sourceAccountId?: string;
  destinationAccountId?: string;
  accountLabel: string;
  entries: TransactionEntry[];
};

export type TransactionDraft = {
  type: TransactionType;
  amount: number;
  date: string;
  note?: string;
  categoryId?: string;
  accountId?: string;
  fromAccountId?: string;
  toAccountId?: string;
  investmentActivity?: InvestmentActivity;
};

export type Budget = { categoryId: string; allocatedAmount: number };
export type BudgetCycle = { startDate: string; endDate: string };
export type BudgetReallocation = { id: string; fromCategoryId: string; toCategoryId: string; amount: number; date: string; note?: string };
export type BudgetReallocationDraft = { fromCategoryId: string; toCategoryId: string; amount: number; date: string; note?: string };
export type Debt = { id: string; accountId: string; providerName: string; type: DebtType; dueDate?: string; monthlyPayment?: number };
export type CreateDebtDraft = { type: DebtType; providerName: string; openingBalance: number; dueDate?: string; monthlyPayment?: number };
export type UpdateDebtDraft = CreateDebtDraft;
export type DebtPaymentDraft = { debtId: string; fromAccountId: string; amount: number; date: string; note?: string };
export type BorrowDebtDraft = { amount: number; date: string; note?: string; toAccountId: string; debtId?: string; newDebt?: CreateDebtDraft };
export type DebtPaymentResult = {
  transactionId: string;
  debtId: string;
  debtName: string;
  sourceAccountId: string;
  sourceAccountName: string;
  amount: number;
  date: string;
  sourceBalanceBefore: number;
  sourceBalanceAfter: number;
  debtOutstandingBefore: number;
  debtOutstandingAfter: number;
  nextPaymentDate?: string;
};
export type DebtGroupSummary = { type: DebtType; debts: Debt[]; debtCount: number; totalOutstanding: number };
export type DebtDashboardSummary = {
  totalOutstanding: number;
  totalMonthlyPayment: number;
  remainingPlannedThisCycle: number;
  activeDebtCount: number;
  paidThisCycle: number;
  payoffProgress: number;
  nextDebt?: { debt: Debt; outstanding: number };
};
export type PersonalAsset = {
  id: string;
  name: string;
  type: PersonalAssetType;
  marketValue: number;
  liquidationValue: number;
  isLiquidatable: boolean;
  status: PersonalAssetStatus;
};
export type PersonalAssetDraft = Omit<PersonalAsset, "id">;

export type ExitPlanFund = { id: string; name: string; openingBalance: number; monthlyContribution: number };
export type ExitPlanSalaryOverride = { month: string; amount: number };
export type ExitPlan = {
  startMonth: string;
  monthCount: number;
  lastSalaryDefault: number;
  accountIds: string[];
  funds: ExitPlanFund[];
  salaryOverrides: ExitPlanSalaryOverride[];
};
export type ExitPlanDraft = Omit<ExitPlan, "funds"> & { funds: Array<Omit<ExitPlanFund, "id">> };
export type ExitPlanProjectionMonth = {
  month: string;
  label: string;
  fundBalance: number;
  monthlyDebtPayment: number;
  debtOutstanding: number;
  continueWorking: number;
  lastSalary: number;
  exitCapital: number;
  liquidationCoverage: number;
  potentialPosition: number;
};
export type ContractExitPlan = {
  contractEndDate: string;
  expectedSalary: number;
  expectedSaving: number;
  bpjsOpeningBalance: number;
  bpjsContribution: number;
  /** Explicit per-cycle planning values; real Savings transfers never change these. */
  savingOverrides?: ContractExitSavingOverride[];
};
export type ContractExitSavingOverride = { cycleStartDate: string; amount: number };
export type ContractExitSavingOverrideDraft = ContractExitSavingOverride;
export type ContractExitPlanDraft = Omit<ContractExitPlan, "savingOverrides">;
export type DebtScheduleDraft = {
  debtId: string; startMonth: string; expectedBalance: number;
  previous: DebtPaymentPlan[]; amounts: number[];
};
export type DebtPaymentPlan = { debtId: string; cycleStartDate: string; amount: number };
export type FinancialPlanItem = { id: string; name: string; amount: number; sortOrder: number; overrideOnly?: boolean };
export type FinancialPlanItemOverride = { itemId: string; amount?: number; isExcluded?: boolean };
export type FinancialPlanCycleOverride = { cycleStartDate: string; expectedIncome?: number; itemOverrides: FinancialPlanItemOverride[] };
export type FinancialPlan = {
  year?: number;
  startCycleDate: string;
  endCycleDate: string;
  incomeCategoryId: string;
  expectedIncome: number;
  items: FinancialPlanItem[];
  cycleOverrides: FinancialPlanCycleOverride[];
};
export type FinancialPlanDraft = Omit<FinancialPlan, "cycleOverrides" | "items"> & { items: Array<Omit<FinancialPlanItem, "id" | "sortOrder"> & { id?: string }> };
export type FinancialPlanCycleOverrideDraft = FinancialPlanCycleOverride;
export type FinancialPlanCycleSummary = {
  storageKey: string;
  range: PeriodRange;
  expectedIncome: number;
  actualIncome: number;
  income: number;
  incomeSource: "expected" | "actual";
  /** Actual loan proceeds posted during this financial cycle. */
  borrowedFunds: number;
  /** Income plus Borrowed funds available for this cycle's planned outgoings. */
  availableFunds: number;
  bills: Array<{ item: FinancialPlanItem; amount: number; isOverridden: boolean }>;
  billTotal: number;
  debtPayments: Array<{ debt: Debt; plannedAmount: number; actualAmount: number; unpaidAmount: number; amount: number; source: "planned" | "actual" }>;
  debtTotal: number;
  outgoingTotal: number;
  remaining: number;
};
export type ContractExitProjectionCycle = {
  cycleStartDate: string;
  endDate: string;
  label: string;
  status: "actual" | "projected";
  salary: number;
  salarySource: "actual" | "expected";
  spendingAllowance: number;
  savingsBalance: number;
  /** The planned Savings amount used for this scenario's cycle. */
  savingTarget: number;
  savingTargetSource: "default" | "override";
  savingsContribution: number;
  bpjsBalance: number;
  debtPayment: number;
  debtOutstanding: number;
  debtBreakdown: Array<{ debtId: string; name: string; payment: number; outstanding: number }>;
  exitBalance: number;
};
export type PersonalAssetSummary = {
  liquidAssets: number;
  nonLiquidAssets: number;
  physicalAssetTotal: number;
  liquidationCoverage: number;
};
export type FinanceData = { accounts: Account[]; categories: Category[]; budgets: Budget[]; budgetCycle: BudgetCycle; budgetReallocations: BudgetReallocation[]; debts: Debt[]; transactions: FinancialTransaction[]; personalAssets: PersonalAsset[]; exitPlan?: ExitPlan; contractExitPlan?: ContractExitPlan; debtPaymentPlans?: DebtPaymentPlan[]; debtScheduleReviewIds?: string[]; financialPlan?: FinancialPlan; financialPlans?: FinancialPlan[]; settings: FinanceSettings; referenceDate?: string };
export type AccountWithBalance = Account & { currentBalance: number };
export type EnrichedTransaction = FinancialTransaction & { category?: Category };
export type BudgetSummary = Budget & { category: Category; initialAllocatedAmount: number; spentAmount: number; remainingAmount: number; isUnbudgeted: boolean };
export type WeeklyBudgetGuide = { startDate: string; endDate: string; allocation: number; spentAmount: number; carryIn: number; carryOut: number };

export type DashboardSummary = {
  cycleLabel: string;
  assetTotal: number;
  liabilityTotal: number;
  netWorth: number;
  incomeTotal: number;
  expenseTotal: number;
  remaining: number;
  accounts: AccountWithBalance[];
  budgets: BudgetSummary[];
  recentTransactions: EnrichedTransaction[];
  period: PeriodSummary;
};

export type PeriodRange = { startDate: string; endDate: string; label: string };
export type PeriodSummary = {
  range: PeriodRange;
  incomeTotal: number;
  expenseTotal: number;
  debtPayments: number;
  borrowingProceeds: number;
  investmentPurchases: number;
  /** Cash returned by an investment sale or redemption in the selected period. */
  investmentProceeds: number;
  spendingTotal: number;
  /** Net transfers between operational accounts and Savings; an allocation, not spending. */
  savingsAllocationTotal: number;
  netChange: number;
  assetTotal: number;
  liquidAssetTotal: number;
  nonLiquidAssetTotal: number;
  physicalAssetTotal: number;
  liabilityTotal: number;
  netWorth: number;
  expenseByCategory: Array<{ category: Category; amount: number }>;
  recentTransactions: EnrichedTransaction[];
};

/** Sections that a user may include in a downloaded financial report. */
export type ReportSection = "summary" | "transactions" | "categories" | "accounts" | "debt" | "financial-plan" | "personal-assets" | "exit-plan";
export type ReportOptions = {
  startDate: string;
  endDate: string;
  sections: ReportSection[];
};
export type ReportAccountBalance = AccountWithBalance & { asOfDate: string };
export type ReportDebtBalance = Debt & { outstanding: number; accountName: string };
export type ReportSnapshot = {
  ownerName: string;
  locale: "id" | "en";
  createdAt: string;
  range: PeriodRange;
  summary: PeriodSummary;
  transactions: EnrichedTransaction[];
  accounts: ReportAccountBalance[];
  debts: ReportDebtBalance[];
  financialPlanCycles: FinancialPlanCycleSummary[];
  personalAssets: PersonalAsset[];
  exitPlanProjection: ExitPlanProjectionMonth[];
  contractExitProjection: ContractExitProjectionCycle[];
};
