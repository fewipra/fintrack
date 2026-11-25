import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { DebtPaymentResult, FinanceData } from "@/lib/finance/types";
import { createRequestId } from "@/lib/id";

type MutationResult = { id: string; transactionId?: string } & Partial<DebtPaymentResult>;
type MutationResponse = { data: FinanceData; result: MutationResult };
type RpcTransport = (name: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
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
    const assetOperation = ["createPersonalAsset", "updatePersonalAsset", "deletePersonalAsset", "disposePersonalAsset", "saveExitPlan"].includes(action);
    const financialPlanOperation = ["saveFinancialPlan", "setFinancialPlanCycleOverride", "setCycleStart"].includes(action);
    const rpcName = financialPlanOperation ? "fintrack_financial_plan_mutate" : action === "saveContractExitPlan" || action === "saveDebtPaymentPlan" || action === "setFinancialAccountGroup" ? "fintrack_contract_exit_mutate" : assetOperation ? "fintrack_assets_mutate" : "fintrack_mutate";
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
  return { ...data, personalAssets: data.personalAssets ?? [], debtPaymentPlans: data.debtPaymentPlans ?? [], financialPlan: data.financialPlan ?? undefined };
}
