import type { Account, AccountDraft, Category, CategoryDraft, CreateDebtDraft, Debt, FinanceData, UpdateDebtDraft } from "@/lib/finance/types";

export class CatalogValidationError extends Error {}

function makeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function assertAccount(data: FinanceData, id: string | undefined, predicate: (account: Account) => boolean, label: string) {
  if (!id) return;
  const account = data.accounts.find((item) => item.id === id);
  if (!account || !predicate(account)) throw new CatalogValidationError(`${label} is invalid.`);
}

export function validateCategoryDraft(data: FinanceData, draft: CategoryDraft) {
  if (!draft.name.trim()) throw new CatalogValidationError("Category name is required.");
  if (draft.type === "expense") assertAccount(data, draft.defaultAccountId, (account) => !account.isGroup && (account.type === "asset" || account.subtype === "credit_card" || account.subtype === "paylater"), "Default source account");
  if (draft.type === "income") assertAccount(data, draft.defaultAccountId, (account) => !account.isGroup && account.type === "asset", "Default destination account");
  if (draft.type === "investment") {
    assertAccount(data, draft.defaultFundingAccountId, (account) => !account.isGroup && account.type === "asset" && account.subtype !== "investment", "Default funding account");
    assertAccount(data, draft.defaultInvestmentAccountId, (account) => !account.isGroup && account.type === "asset" && account.subtype === "investment", "Default investment account");
  }
}

export function createCategory(data: FinanceData, draft: CategoryDraft): Category {
  validateCategoryDraft(data, draft);
  return { ...draft, id: makeId("category"), name: draft.name.trim(), isDefault: false, isArchived: false };
}

export function updateCategory(data: FinanceData, current: Category, draft: CategoryDraft): Category {
  validateCategoryDraft(data, draft);
  return { ...current, ...draft, name: draft.name.trim() };
}

export function validateAccountDraft(draft: AccountDraft) {
  if (!draft.name.trim()) throw new CatalogValidationError("Account name is required.");
  if (!Number.isFinite(draft.openingBalance)) throw new CatalogValidationError("Opening balance must be a valid number.");
}

export function createAccount(data: FinanceData, draft: AccountDraft): Account {
  validateAccountDraft(draft);
  return { ...draft, id: makeId("account"), name: draft.name.trim() };
}

export function updateAccount(data: FinanceData, current: Account, draft: AccountDraft): Account {
  validateAccountDraft(draft);
  return { ...current, ...draft, name: draft.name.trim() };
}

const debtPresentation = {
  credit_card: { label: "Credit Card", icon: "bank-card" as const, color: "rose" as const },
  paylater: { label: "PayLater", icon: "wallet" as const, color: "violet" as const },
  personal_loan: { label: "Personal Loan", icon: "landmark" as const, color: "amber" as const },
  installment: { label: "Installment", icon: "bank-card" as const, color: "amber" as const },
  personal_debt: { label: "Personal Debt", icon: "wallet" as const, color: "blue" as const },
};

export const debtTypeLabel = (type: Debt["type"]) => debtPresentation[type].label;

function validateDebtDraft(draft: CreateDebtDraft) {
  const providerName = draft.providerName.trim();
  if (!providerName) throw new CatalogValidationError("Bill or provider name is required.");
  if (!Number.isFinite(draft.openingBalance) || draft.openingBalance < 0) throw new CatalogValidationError("Opening balance cannot be negative.");
  if (draft.monthlyPayment !== undefined && (!Number.isFinite(draft.monthlyPayment) || draft.monthlyPayment < 0)) throw new CatalogValidationError("Monthly payment cannot be negative.");
  return providerName;
}

export function createDebt(data: FinanceData, draft: CreateDebtDraft): { account: Account; debt: Debt } {
  const providerName = validateDebtDraft(draft);
  const presentation = debtPresentation[draft.type];
  const accountId = makeId("debt-account");
  return {
    account: { id: accountId, name: providerName, type: "liability", subtype: draft.type, openingBalance: draft.openingBalance, icon: presentation.icon, color: presentation.color },
    debt: { id: makeId("debt"), accountId, providerName, type: draft.type, dueDate: draft.dueDate, monthlyPayment: draft.monthlyPayment || undefined },
  };
}

export function updateDebt(data: FinanceData, current: Debt, draft: UpdateDebtDraft): { account: Account; debt: Debt } {
  const providerName = validateDebtDraft(draft);
  const existingAccount = data.accounts.find((account) => account.id === current.accountId);
  if (!existingAccount) throw new CatalogValidationError("Debt account not found.");
  const presentation = debtPresentation[draft.type];
  return {
    account: { ...existingAccount, name: providerName, subtype: draft.type, openingBalance: draft.openingBalance, icon: presentation.icon, color: presentation.color },
    debt: { ...current, providerName, type: draft.type, dueDate: draft.dueDate, monthlyPayment: draft.monthlyPayment || undefined },
  };
}
