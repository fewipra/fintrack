"use client";

import { CheckCircle2 } from "lucide-react";

import { formatIdr, formatShortDate } from "@/lib/finance/format";
import type { DebtPaymentResult } from "@/lib/finance/types";

export function PaymentReceipt({ result, action }: { result: DebtPaymentResult; action?: React.ReactNode }) {
  return <section className="rounded-[1.7rem] bg-white p-5 text-center shadow-[0_14px_35px_-28px_rgba(15,23,42,0.35)]"><span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-emerald-100 text-emerald-700"><CheckCircle2 size={24} /></span><h2 className="mt-3 text-lg font-extrabold">Payment recorded</h2><p className="mt-1 text-sm text-slate-500">{formatIdr(result.amount)} · {formatShortDate(result.date)}</p><div className="mt-5 space-y-3 text-left"><BalanceChange label={result.sourceAccountName} before={result.sourceBalanceBefore} after={result.sourceBalanceAfter} /><BalanceChange label={result.debtName} before={result.debtOutstandingBefore} after={result.debtOutstandingAfter} liability /></div>{result.debtOutstandingAfter <= 0 ? <p className="mt-4 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800">Debt paid off.</p> : result.nextPaymentDate ? <p className="mt-4 rounded-2xl bg-slate-50 px-4 py-3 text-sm font-medium text-slate-600">Next payment: <strong>{formatShortDate(result.nextPaymentDate)}</strong></p> : null}{action && <div className="mt-5">{action}</div>}</section>;
}

function BalanceChange({ label, before, after, liability = false }: { label: string; before: number; after: number; liability?: boolean }) {
  return <div className="rounded-2xl bg-slate-50 p-3"><p className="text-xs font-bold text-slate-500">{liability ? `Outstanding ${label}` : `${label} balance`}</p><div className="mt-1 flex flex-wrap items-center justify-between gap-2 break-words text-sm tabular-nums"><span className="font-semibold text-slate-400">{formatIdr(before)}</span><span className="text-slate-300">→</span><span className={`font-extrabold ${liability ? "text-rose-600" : "text-slate-900"}`}>{formatIdr(after)}</span></div></div>;
}
