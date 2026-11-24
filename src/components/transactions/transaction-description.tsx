import { formatShortDate } from "@/lib/finance/format";
import { getTransactionKind, getTransactionTitle } from "@/lib/finance/transaction-labels";
import type { EnrichedTransaction } from "@/lib/finance/types";

export function TransactionDescription({ transaction }: { transaction: EnrichedTransaction }) {
  const title = getTransactionTitle(transaction);
  const kind = getTransactionKind(transaction);
  const context = [transaction.category?.name, kind].filter((value, index, values) => value && value !== title && values.indexOf(value) === index).join(" · ");
  return <span className="block min-w-0 [overflow-wrap:anywhere]">
    <span className="block whitespace-pre-wrap text-sm font-bold leading-5 text-slate-800">{title}</span>
    {context && <span className="mt-1 block text-xs font-medium text-slate-500">{context}</span>}
    <span className="mt-1 block text-[11px] leading-4 text-slate-400">{transaction.accountLabel} · {formatShortDate(transaction.date)}</span>
  </span>;
}
