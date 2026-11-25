import { useState } from "react";
import { getSuggestedDebtPayment } from "@/lib/finance/calculations";
import type { FinanceData } from "@/lib/finance/types";

export function useDebtPaymentAmount(data: FinanceData, debtId: string, date: string, outstanding: number, savedAmount?: number) {
  const [override, setOverride] = useState<string | null>(savedAmount === undefined ? null : String(savedAmount));
  const value = override ?? String(getSuggestedDebtPayment(data, debtId, date, outstanding));
  const amount = Number(value);
  return {
    value, amount, setOverride,
    valid: Number.isSafeInteger(amount) && amount > 0 && amount <= outstanding && Boolean(date),
  };
}
