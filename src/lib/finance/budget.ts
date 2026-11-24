import { getBudgetSummaries } from "@/lib/finance/calculations";
import type { BudgetReallocation, BudgetReallocationDraft, FinanceData } from "@/lib/finance/types";

export class BudgetValidationError extends Error {}

function makeId() {
  return `budget-reallocation-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createBudgetReallocation(data: FinanceData, draft: BudgetReallocationDraft): BudgetReallocation {
  if (!Number.isFinite(draft.amount) || draft.amount <= 0) throw new BudgetValidationError("Reallocation amount must be greater than Rp0.");
  if (!draft.date) throw new BudgetValidationError("Reallocation date is required.");
  if (draft.fromCategoryId === draft.toCategoryId) throw new BudgetValidationError("Source and destination categories must be different.");
  const summaries = getBudgetSummaries(data);
  const source = summaries.find((item) => item.categoryId === draft.fromCategoryId);
  const destination = summaries.find((item) => item.categoryId === draft.toCategoryId);
  if (!source || !destination) throw new BudgetValidationError("Select valid expense categories.");
  if (draft.amount > source.allocatedAmount) throw new BudgetValidationError("Amount exceeds the source category's effective allocation.");
  return { id: makeId(), fromCategoryId: source.categoryId, toCategoryId: destination.categoryId, amount: draft.amount, date: draft.date, note: draft.note?.trim() || undefined };
}
