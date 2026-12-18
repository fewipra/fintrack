"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import { getAccountBalances, getBudgetSummaries, getContractExitProjection, getDashboardSummary, getDebtDashboardSummary, getExitPlanProjection, getPeriodSummary, getTransactions } from "@/lib/finance/calculations";
import { SupabaseFinanceRepository } from "@/lib/finance/supabase-repository";
import type { AccountDraft, BorrowDebtDraft, DebtScheduleDraft, CategoryDraft, ContractExitPlanDraft, ContractExitSavingOverrideDraft, CreateDebtDraft, DebtPaymentDraft, DebtPaymentResult, ExitPlanDraft, FinanceData, FinancialPlanCycleOverrideDraft, FinancialPlanDraft, OnboardingState, PeriodRange, PeriodSummary, PersonalAssetDraft, TransactionDraft, UpdateDebtDraft } from "@/lib/finance/types";

const emptyData: FinanceData = {
  accounts: [], categories: [], debts: [], transactions: [], personalAssets: [], budgets: [], budgetReallocations: [],
  budgetCycle: { startDate: "1970-01-01", endDate: "1970-01-01" },
  settings: { cycleMode: "calendar_month", isConfigured: false }, referenceDate: "1970-01-01",
};
type FinanceContextValue = {
  data: FinanceData; accounts: ReturnType<typeof getAccountBalances>; dashboard: ReturnType<typeof getDashboardSummary>;
  transactions: ReturnType<typeof getTransactions>; budgets: ReturnType<typeof getBudgetSummaries>; debtDashboard: ReturnType<typeof getDebtDashboardSummary>; exitPlanProjection: ReturnType<typeof getExitPlanProjection>; contractExitProjection: ReturnType<typeof getContractExitProjection>;
  status: "loading" | "ready" | "error"; error: string | null; refresh: () => Promise<void>;
  createTransaction: (draft: TransactionDraft) => Promise<string>;
  updateTransaction: (id: string, draft: TransactionDraft) => Promise<void>; deleteTransaction: (id: string) => Promise<void>;
  createDebt: (draft: CreateDebtDraft) => Promise<string>; updateDebt: (id: string, draft: UpdateDebtDraft) => Promise<void>; deleteDebt: (id: string) => Promise<void>;
  payDebt: (draft: DebtPaymentDraft) => Promise<DebtPaymentResult>;
  borrowDebt: (draft: BorrowDebtDraft, id?: string) => Promise<string>;
  createCategory: (draft: CategoryDraft) => Promise<string>; updateCategory: (id: string, draft: CategoryDraft) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>; restoreCategory: (id: string) => Promise<void>;
  createAccount: (draft: AccountDraft) => Promise<string>; updateAccount: (id: string, draft: AccountDraft) => Promise<void>; deleteAccount: (id: string) => Promise<void>;
  createPersonalAsset: (draft: PersonalAssetDraft) => Promise<string>; updatePersonalAsset: (id: string, draft: PersonalAssetDraft) => Promise<void>; deletePersonalAsset: (id: string) => Promise<void>; disposePersonalAsset: (id: string) => Promise<void>;
  saveExitPlan: (draft: ExitPlanDraft) => Promise<void>;
  saveContractExitPlan: (draft: ContractExitPlanDraft) => Promise<void>;
  setContractExitSavingOverride: (draft: ContractExitSavingOverrideDraft) => Promise<void>;
  replaceDebtSchedule: (draft: DebtScheduleDraft) => Promise<void>;
  saveFinancialPlan: (draft: FinancialPlanDraft) => Promise<void>;
  setFinancialPlanCycleOverride: (draft: FinancialPlanCycleOverrideDraft) => Promise<void>;
  setCycleStart: (month: string, date: string | null) => Promise<void>;
  updateFinanceSettings: (settings: Partial<FinanceData["settings"]>) => Promise<void>;
  resetTransactions: () => Promise<void>;
  getPeriodSummary: (range: PeriodRange) => PeriodSummary;
  saveOnboardingStep: (step: OnboardingState["step"]) => Promise<void>; completeOnboarding: () => Promise<void>;
};
const FinanceContext = createContext<FinanceContextValue | null>(null);

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const { user, refreshUser } = useAuth();
  const userId = user?.id;
  const owner = useRef(userId);
  useEffect(() => { owner.current = userId; }, [userId]);
  const [workspace, setWorkspace] = useState<{ owner: string; data: FinanceData } | null>(null);
  const [failure, setFailure] = useState<{ owner: string; message: string } | null>(null);
  const revision = useRef(0);
  const repository = useMemo(() => new SupabaseFinanceRepository(userId ?? ""), [userId]);
  const refresh = useCallback(async () => {
    if (!userId) return;
    const current = ++revision.current;
    try {
      const data = await repository.load();
      if (owner.current === userId && revision.current === current) { setWorkspace({ owner: userId, data }); setFailure(null); }
    } catch (reason) {
      if (owner.current === userId && revision.current === current) setFailure({ owner: userId, message: reason instanceof Error ? reason.message : "Could not load your financial data." });
    }
  }, [repository, userId]);
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setWorkspace(null);
      setFailure(null);
      return refresh();
    });
    const onFocus = () => { if (document.visibilityState === "visible") void refresh(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => { active = false; window.removeEventListener("focus", onFocus); document.removeEventListener("visibilitychange", onFocus); };
  }, [refresh]);
  const data = workspace && workspace.owner === userId ? workspace.data : emptyData;
  const error = failure && failure.owner === userId ? failure.message : null;
  const status = error && data === emptyData ? "error" : data === emptyData ? "loading" : "ready";
  const mutate = async (action: string, draft?: unknown, id?: string) => {
    if (!userId) throw new Error("Please sign in to continue.");
    revision.current += 1;
    const response = await repository.mutate(action, draft, id);
    if (owner.current !== userId) throw new Error("Your active account changed. Reopen the form.");
    revision.current += 1;
    setWorkspace({ owner: userId, data: response.data }); setFailure(null);
    return response.result;
  };
  const summary = useMemo(() => ({ accounts: getAccountBalances(data), dashboard: getDashboardSummary(data), debtDashboard: getDebtDashboardSummary(data), transactions: getTransactions(data), budgets: getBudgetSummaries(data), exitPlanProjection: getExitPlanProjection(data), contractExitProjection: getContractExitProjection(data) }), [data]);
  const value: FinanceContextValue = {
    data, ...summary, status, error, refresh,
    createTransaction: async draft => (await mutate("createTransaction",draft)).id,
    updateTransaction: async (id,draft) => { await mutate(data.transactions.find(transaction => transaction.id === id)?.debtActivity === "borrow" ? "updateBorrowDebt" : "updateTransaction",draft,id); },
    deleteTransaction: async id => { await mutate(data.transactions.find(transaction => transaction.id === id)?.debtActivity === "borrow" ? "deleteBorrowDebt" : "deleteTransaction",{},id); },
    createDebt: async draft => (await mutate("createDebt",draft)).id,
    updateDebt: async (id,draft) => { await mutate("updateDebt",draft,id); },
    deleteDebt: async id => { await mutate("deleteDebt",{},id); },
    payDebt: async draft => await mutate("payDebt",draft) as DebtPaymentResult,
    borrowDebt: async (draft,id) => (await mutate(id ? "updateBorrowDebt" : "borrowDebt",draft,id)).id,
    createCategory: async draft => (await mutate("createCategory",draft)).id,
    updateCategory: async (id,draft) => { await mutate("updateCategory",draft,id); },
    deleteCategory: async id => { await mutate("deleteCategory",{},id); },
    restoreCategory: async id => { await mutate("restoreCategory",{},id); },
    createAccount: async draft => { const result = await mutate("createAccount",draft); if (draft.type === "asset" && draft.financialGroup) await mutate("setFinancialAccountGroup", { financialGroup: draft.financialGroup }, result.id); return result.id; },
    updateAccount: async (id,draft) => { await mutate("updateAccount",draft,id); if (draft.type === "asset" && draft.financialGroup) await mutate("setFinancialAccountGroup", { financialGroup: draft.financialGroup }, id); },
    deleteAccount: async id => { await mutate("deleteAccount",{},id); },
    createPersonalAsset: async draft => (await mutate("createPersonalAsset",draft)).id,
    updatePersonalAsset: async (id,draft) => { await mutate("updatePersonalAsset",draft,id); },
    deletePersonalAsset: async id => { await mutate("deletePersonalAsset",{},id); },
    disposePersonalAsset: async id => { await mutate("disposePersonalAsset",{},id); },
    saveExitPlan: async draft => { await mutate("saveExitPlan",draft); },
    saveContractExitPlan: async draft => { await mutate("saveContractExitPlan",draft); },
    setContractExitSavingOverride: async draft => { await mutate("setContractExitSavingOverride",draft); },
    replaceDebtSchedule: async draft => { await mutate("replaceDebtSchedule",draft); },
    saveFinancialPlan: async draft => { await mutate("saveFinancialPlan",draft); },
    setFinancialPlanCycleOverride: async draft => { await mutate("setFinancialPlanCycleOverride",draft); },
    setCycleStart: async (month,date) => { await mutate("setCycleStart", { month, date }); },
    updateFinanceSettings: async settings => { await mutate("updateFinanceSettings",settings); },
    resetTransactions: async () => { await repository.resetTransactions(); await refresh(); },
    getPeriodSummary: range => getPeriodSummary(data,range),
    saveOnboardingStep: async step => { await repository.saveOnboardingStep(step); await refreshUser(); },
    completeOnboarding: async () => { await repository.completeOnboarding(); await refreshUser(); },
  };
  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance() {
  const value = useContext(FinanceContext);
  if (!value) throw new Error("useFinance must be used inside FinanceProvider.");
  return value;
}
