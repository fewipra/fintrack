import type { EnrichedTransaction } from "./types";

export function getTransactionKind(transaction: EnrichedTransaction) {
  if (transaction.type === "income") return "Income";
  if (transaction.type === "expense") return "Expense";
  if (transaction.type === "transfer") return transaction.debtActivity === "borrow" ? "Borrowing" : transaction.debtId ? "Debt payment" : "Transfer";
  return transaction.investmentActivity === "sell" ? "Sell investment" : transaction.investmentActivity === "redemption" ? "Investment redemption" : "Buy investment";
}

export function getTransactionTitle(transaction: EnrichedTransaction) {
  return transaction.note?.trim() || transaction.category?.name || getTransactionKind(transaction);
}
