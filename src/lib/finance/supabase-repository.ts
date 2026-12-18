import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { DebtPaymentResult, FinanceData } from "@/lib/finance/types";
import { createRequestId } from "@/lib/id";

type MutationResult = { id: string; transactionId?: string } & Partial<DebtPaymentResult>;
type MutationResponse = { data: FinanceData; result: MutationResult };
type RpcTransport = (name: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
const mutationEndpoints: Record<string, string> = {
  createPersonalAsset: "fintrack_assets_mutate",
  updatePersonalAsset: "fintrack_assets_mutate",
  deletePersonalAsset: "fintrack_assets_mutate",
  disposePersonalAsset: "fintrack_assets_mutate",
  saveExitPlan: "fintrack_assets_mutate",
  saveFinancialPlan: "fintrack_annual_plan_mutate",
  setFinancialPlanCycleOverride: "fintrack_annual_plan_mutate",
  setCycleStart: "fintrack_financial_plan_mutate",
  saveContractExitPlan: "fintrack_contract_exit_mutate",
  setContractExitSavingOverride: "fintrack_contract_exit_mutate",
  setFinancialAccountGroup: "fintrack_contract_exit_mutate",
  replaceDebtSchedule: "replace_debt_schedule",
  borrowDebt: "fintrack_borrow_mutate",
  updateBorrowDebt: "fintrack_borrow_mutate",
  deleteBorrowDebt: "fintrack_borrow_mutate",
};

export class SupabaseFinanceRepository {
  constructor(private owner: string, private rpc: RpcTransport = (name, args) => getSupabaseBrowserClient().rpc(name, args)) {}
  // Keep an unconfirmed request ID for retries after a lost response.
  private requests = new Map<string, string>();
  async load(): Promise<FinanceData> {
    const { data, error } = await this.rpc("get_finance_data");
    if (error) throw new Error(error.message);
    return normalizeFinanceData(data);
  }
  async mutate(action: string, draft: unknown = {}, id?: string): Promise<MutationResponse> {
    const key = JSON.stringify([this.owner, action, id ?? null, draft], (_key, value) => value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a],[b]) => a.localeCompare(b))) : value);
    const request = this.requests.get(key) ?? createRequestId();
    this.requests.set(key, request);
    const rpcName = mutationEndpoints[action] ?? "fintrack_mutate";
    const { data, error } = await this.rpc(rpcName, { p_action: action, p_id: id ?? null, p_draft: draft, p_request_id: request });
    if (error) throw new Error(error.message);
    this.requests.delete(key);
    const response = data as MutationResponse;
    return { ...response, data: normalizeFinanceData(response.data) };
  }
  async saveOnboardingStep(step: number) {
    const { error } = await this.rpc("set_fintrack_onboarding_step", { p_step: step });
    if (error) throw new Error(error.message);
  }
  async completeOnboarding() {
    const { error } = await this.rpc("complete_fintrack_onboarding");
    if (error) throw new Error(error.message);
  }
  async resetTransactions() {
    const { error } = await this.rpc("reset_fintrack_transactions", { p_confirmation: "DELETE" });
    if (error) throw new Error(error.message);
  }
}

// A deployed client may load while a database migration is still being applied.
// Keep existing finance pages readable; asset and Exit Plan writes still require
// the new RPC and correctly return the server error until migration is present.
function normalizeFinanceData(value: unknown): FinanceData {
  const data = value as FinanceData;
  return {
    ...data,
    personalAssets: data.personalAssets ?? [], debtPaymentPlans: data.debtPaymentPlans ?? [], debtScheduleReviewIds: data.debtScheduleReviewIds ?? [], financialPlan: data.financialPlan ?? undefined,
    contractExitPlan: data.contractExitPlan ? { ...data.contractExitPlan, savingOverrides: data.contractExitPlan.savingOverrides ?? [] } : undefined,
  };
}
