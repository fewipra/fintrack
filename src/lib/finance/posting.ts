import { getAccountBalances } from "@/lib/finance/calculations";
import type { Account, FinanceData, FinancialTransaction, TransactionDraft } from "@/lib/finance/types";

export class TransactionValidationError extends Error {}

function requireAccount(data: FinanceData, id: string | undefined, label: string) {
  const account = data.accounts.find((item) => item.id === id);
  if (!account) throw new TransactionValidationError(`${label} is required.`);
  if (account.isGroup) throw new TransactionValidationError(`${label} must be an individual account.`);
  return account;
}

function requireCategory(data: FinanceData, id: string | undefined, type: "income" | "expense" | "investment") {
  const category = data.categories.find((item) => item.id === id && item.type === type && !item.isArchived);
  if (!category) throw new TransactionValidationError(`Select an ${type === "income" ? "income" : type === "expense" ? "expense" : "investment"} category.`);
  return category;
}

function requireAsset(account: Account, label: string) {
  if (account.type !== "asset") throw new TransactionValidationError(`${label} must be an asset account.`);
}

function requireAvailableAssetBalance(data: FinanceData, account: Account, amount: number, replacingTransactionId?: string) {
  if (account.type !== "asset") return;
  const balance = account.openingBalance + data.transactions
    .filter((transaction) => transaction.id !== replacingTransactionId)
    .flatMap((transaction) => transaction.entries)
    .filter((entry) => entry.accountId === account.id)
    .reduce((sum, entry) => sum + entry.signedAmount, 0);
  if (amount > balance) throw new TransactionValidationError(`Insufficient balance in ${account.name}.`);
}

function makeId() {
  return `txn-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function postTransaction(data: FinanceData, draft: TransactionDraft, id = makeId()): FinancialTransaction {
  if (!Number.isFinite(draft.amount) || draft.amount <= 0) throw new TransactionValidationError("Amount must be greater than Rp0.");
  if (!draft.date) throw new TransactionValidationError("Transaction date is required.");
  const note = draft.note?.trim() || undefined;

  if (draft.type === "income") {
    const category = requireCategory(data, draft.categoryId, "income");
    const account = requireAccount(data, draft.accountId, "Destination account");
    requireAsset(account, "Destination account");
    return { id, type: "income", amount: draft.amount, date: draft.date, note, categoryId: category.id, destinationAccountId: account.id, accountLabel: account.name, entries: [{ accountId: account.id, signedAmount: draft.amount }] };
  }

  if (draft.type === "expense") {
    const category = requireCategory(data, draft.categoryId, "expense");
    const account = requireAccount(data, draft.accountId, "Payment source");
    requireAvailableAssetBalance(data, account, draft.amount, id);
    const debt = data.debts.find((item) => item.accountId === account.id);
    return { id, type: "expense", amount: draft.amount, date: draft.date, note, categoryId: category.id, debtId: debt?.id, sourceAccountId: account.id, accountLabel: account.name, entries: [{ accountId: account.id, signedAmount: account.type === "liability" ? draft.amount : -draft.amount }] };
  }

  if (draft.type === "transfer") {
    const from = requireAccount(data, draft.fromAccountId, "Source account");
    const to = requireAccount(data, draft.toAccountId, "Destination account");
    requireAsset(from, "Source account");
    if (from.id === to.id) throw new TransactionValidationError("Source and destination accounts must be different.");
    requireAvailableAssetBalance(data, from, draft.amount, id);
    const debt = data.debts.find((item) => item.accountId === to.id);
    if (to.type === "liability") {
      const outstanding = getAccountBalances(data).find((account) => account.id === to.id)?.currentBalance ?? 0;
      if (draft.amount > outstanding) throw new TransactionValidationError(`Payment cannot exceed the outstanding balance of ${to.name}.`);
      return { id, type: "transfer", amount: draft.amount, date: draft.date, note, debtId: debt?.id, sourceAccountId: from.id, destinationAccountId: to.id, accountLabel: `${from.name} → ${to.name}`, entries: [{ accountId: from.id, signedAmount: -draft.amount }, { accountId: to.id, signedAmount: -draft.amount }] };
    }
    return { id, type: "transfer", amount: draft.amount, date: draft.date, note, sourceAccountId: from.id, destinationAccountId: to.id, accountLabel: `${from.name} → ${to.name}`, entries: [{ accountId: from.id, signedAmount: -draft.amount }, { accountId: to.id, signedAmount: draft.amount }] };
  }

  const activity = draft.investmentActivity ?? "buy";
    const from = requireAccount(data, draft.fromAccountId, "Source account");
    const to = requireAccount(data, draft.toAccountId, "Destination account");
    if (from.id === to.id) throw new TransactionValidationError("Source and destination accounts must be different.");
  if (activity === "buy") {
    requireAsset(from, "Funding source");
    if (from.subtype === "investment" || to.subtype !== "investment") throw new TransactionValidationError("Buy must move from an asset account to an investment account.");
  } else if (from.subtype !== "investment" || to.type !== "asset" || to.subtype === "investment") {
    throw new TransactionValidationError("Sell or redemption must move from an investment account to an asset account.");
  }
  requireAvailableAssetBalance(data, from, draft.amount, id);
  const category = requireCategory(data, draft.categoryId, "investment");
  return { id, type: "investment", amount: draft.amount, date: draft.date, note, categoryId: category.id, investmentActivity: activity, sourceAccountId: from.id, destinationAccountId: to.id, accountLabel: `${from.name} → ${to.name}`, entries: [{ accountId: from.id, signedAmount: -draft.amount }, { accountId: to.id, signedAmount: draft.amount }] };
}
