import { getAccountBalances } from "@/lib/finance/calculations";
import { postTransaction, TransactionValidationError } from "@/lib/finance/posting";
import type { DebtPaymentDraft, DebtPaymentResult, FinanceData, FinancialTransaction } from "@/lib/finance/types";

export function shiftCalendarMonth(date: string, amount: number) {
  const [year, month, day] = date.split("-").map(Number);
  const target = new Date(Date.UTC(year, month - 1 + amount, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.toISOString().slice(0, 10);
}

export function postDebtPayment(data: FinanceData, draft: DebtPaymentDraft, id?: string): { transaction: FinancialTransaction; result: DebtPaymentResult } {
  const debt = data.debts.find((item) => item.id === draft.debtId);
  if (!debt) throw new TransactionValidationError("A debt must be selected.");
  const balances = getAccountBalances(data);
  const source = balances.find((account) => account.id === draft.fromAccountId);
  const liability = balances.find((account) => account.id === debt.accountId);
  if (!source || source.type !== "asset") throw new TransactionValidationError("The payment source must be an asset account.");
  if (!liability) throw new TransactionValidationError("The debt liability account was not found.");
  const transaction = postTransaction(data, { type: "transfer", amount: draft.amount, date: draft.date, note: draft.note, fromAccountId: source.id, toAccountId: liability.id }, id);
  const nextPaymentDate = debt.dueDate ? shiftCalendarMonth(debt.dueDate, 1) : undefined;
  return {
    transaction,
    result: {
      transactionId: transaction.id,
      debtId: debt.id,
      debtName: debt.providerName,
      sourceAccountId: source.id,
      sourceAccountName: source.name,
      amount: draft.amount,
      date: draft.date,
      sourceBalanceBefore: source.currentBalance,
      sourceBalanceAfter: source.currentBalance - draft.amount,
      debtOutstandingBefore: liability.currentBalance,
      debtOutstandingAfter: liability.currentBalance - draft.amount,
      nextPaymentDate,
    },
  };
}
