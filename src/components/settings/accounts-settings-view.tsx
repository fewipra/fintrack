"use client";

import { ArrowRight, ChevronDown, Landmark, PencilLine, Plus, Trash2, WalletCards } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AppIcon } from "@/components/app/app-icon";
import { ResponsiveDialog, SettingsField, SettingsPage, dangerButton, primaryButton, secondaryButton } from "@/components/settings/settings-ui";
import { debtTypeLabel } from "@/lib/finance/catalog";
import { formatIdr, formatShortDate } from "@/lib/finance/format";
import { useFinance } from "@/lib/finance/store";
import type { Account, AccountColor, AccountDraft, AccountIcon, AccountSubtype, AccountType, AccountWithBalance, Debt, DebtType, FinancialAccountGroup } from "@/lib/finance/types";

const icons: AccountIcon[] = ["landmark", "wallet", "car", "chart", "bank-card"];
const colors: AccountColor[] = ["emerald", "violet", "amber", "blue", "rose"];
const financialSubtypes: AccountSubtype[] = ["bank", "cash", "savings", "investment", "other"];
const liabilitySubtypes: AccountSubtype[] = ["credit_card", "paylater", "personal_loan", "installment", "personal_debt", "other"];
const debtTypes: DebtType[] = ["credit_card", "paylater", "personal_loan", "installment", "personal_debt"];
const financialGroups: Array<{ value: FinancialAccountGroup; label: string }> = [{ value: "cash_daily", label: "Cash & Daily" }, { value: "savings", label: "Savings" }, { value: "investment", label: "Investment" }, { value: "other", label: "Other" }];

export function AccountsSettingsView({ embedded = false }: { embedded?: boolean }) {
  const { data, accounts, deleteAccount } = useFinance();
  const [editor, setEditor] = useState<Account | null | undefined>();
  const [removing, setRemoving] = useState<Account | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  async function remove() { if (!removing || saving) return; setSaving(true); try { await deleteAccount(removing.id); setRemoving(null); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not delete account."); } finally { setSaving(false); } }
  const debtAccountIds = new Set(data.debts.map((debt) => debt.accountId));
  const standardAccounts = accounts.filter((account) => !account.isGroup && !debtAccountIds.has(account.id));
  const debtLeafAccounts = accounts.filter((account) => !account.isGroup && debtAccountIds.has(account.id));
  const assetAccounts = standardAccounts.filter((account) => account.type === "asset");
  const otherLiabilities = standardAccounts.filter((account) => account.type === "liability");

  return <SettingsPage embedded={embedded} title="Accounts" description="Manage your accounts, opening balances, and appearance." action={<button onClick={() => setEditor(null)} className={primaryButton}><Plus size={17} />Add</button>}>
    {assetAccounts.length > 0 && <AssetSettingsTree accounts={assetAccounts} onEdit={setEditor} onDelete={(account) => { setRemoving(account); setError(""); }} />}
    {debtLeafAccounts.length > 0 && <DebtSettingsTree accounts={accounts} debtAccounts={debtLeafAccounts} debts={data.debts} />}
    {otherLiabilities.length > 0 && <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-100 bg-white"><div className="flex min-h-14 items-center gap-3 border-b border-slate-100 px-4"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600"><Landmark size={19} /></span><span className="min-w-0"><span className="block text-sm font-extrabold text-slate-900">Other liabilities</span><span className="mt-0.5 block text-xs text-slate-500">Accounts that are not managed as debt.</span></span></div><div className="grid min-w-0 grid-cols-1 gap-3 p-3 xl:grid-cols-2">{otherLiabilities.map((account) => <AccountSettingsCard key={account.id} account={account} onEdit={setEditor} onDelete={(item) => { setRemoving(item); setError(""); }} />)}</div></section>}
    {assetAccounts.length === 0 && otherLiabilities.length === 0 && debtLeafAccounts.length === 0 && <p className="rounded-2xl border border-dashed border-slate-200 p-6 text-sm text-slate-500">No accounts yet. Add an account to get started.</p>}
    {editor !== undefined && <AccountEditor account={editor ?? undefined} onClose={() => setEditor(undefined)} />}
    {removing && <ResponsiveDialog pending={saving} title="Delete account?" onClose={() => setRemoving(null)} footer={<><button type="button" onClick={() => setRemoving(null)} className={secondaryButton}>Cancel</button><button type="button" onClick={remove} className={dangerButton}>Delete account</button></>}><p className="break-words text-sm leading-6 text-slate-600">Delete {removing.name}? This account will be permanently removed. Accounts with transaction history cannot be deleted.</p>{error && <p role="alert" className="text-sm font-semibold text-rose-600">{error}</p>}</ResponsiveDialog>}
  </SettingsPage>;
}

function AssetSettingsTree({ accounts, onEdit, onDelete }: { accounts: AccountWithBalance[]; onEdit: (account: Account) => void; onDelete: (account: Account) => void }) {
  const [expanded, setExpanded] = useState(false);
  const total = accounts.reduce((sum, account) => sum + account.currentBalance, 0);
  return <section className="min-w-0 overflow-hidden rounded-2xl border border-emerald-100 bg-white">
    <button type="button" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)} className="flex min-h-14 w-full min-w-0 items-center gap-3 px-4 text-left transition hover:bg-emerald-50/60">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700"><WalletCards size={19} /></span>
      <span className="min-w-0 flex-1"><span className="block break-words text-sm font-extrabold text-slate-900">Financial Accounts</span><span className="mt-0.5 block text-xs text-slate-500">{accounts.length} accounts · balances and settings</span></span>
      <span className="shrink-0 text-right"><span className="block text-sm font-extrabold tabular-nums text-emerald-700">{formatIdr(total)}</span></span>
      <ChevronDown size={18} className={`shrink-0 text-emerald-600 transition ${expanded ? "rotate-180" : ""}`} />
    </button>
    {expanded && <div className="space-y-3 border-t border-emerald-100 bg-emerald-50/30 p-3">{financialGroups.map((group) => { const children = accounts.filter((account) => (account.financialGroup ?? "cash_daily") === group.value); if (!children.length) return null; return <div key={group.value} className="rounded-2xl border border-emerald-100 bg-white p-3"><div className="mb-3 flex items-center justify-between gap-3 px-1"><span className="text-sm font-extrabold text-slate-900">{group.label}</span><span className="text-xs font-bold tabular-nums text-emerald-700">{formatIdr(children.reduce((sum, account) => sum + account.currentBalance, 0))}</span></div><div className="grid min-w-0 grid-cols-1 gap-3 xl:grid-cols-2">{children.map((account) => <AccountSettingsCard key={account.id} account={account} onEdit={onEdit} onDelete={onDelete} />)}</div></div>; })}</div>}
  </section>;
}

function AccountSettingsCard({ account, onEdit, onDelete }: { account: AccountWithBalance; onEdit: (account: Account) => void; onDelete: (account: Account) => void }) {
  return <article className="min-w-0 rounded-2xl border border-slate-100 bg-white p-4"><div className="flex min-w-0 items-start gap-3"><AppIcon name={account.icon} color={account.color} size="sm" /><div className="min-w-0 flex-1"><h2 className="break-words text-sm font-bold text-slate-900">{account.name}</h2><p className="mt-1 break-words text-xs leading-5 text-slate-500">{account.type === "asset" ? "Financial Account" : "Liability"} · {account.subtype.replaceAll("_", " ")}</p><p className="mt-2 break-words text-base font-extrabold">{formatIdr(account.currentBalance)}</p></div></div><div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3"><button onClick={() => onEdit(account)} className={secondaryButton} aria-label={`Edit ${account.name}`}><PencilLine size={16} />Edit</button><button onClick={() => onDelete(account)} className={dangerButton} aria-label={`Delete ${account.name}`}><Trash2 size={16} />Delete</button></div></article>;
}

function DebtSettingsTree({ accounts, debtAccounts, debts }: { accounts: AccountWithBalance[]; debtAccounts: AccountWithBalance[]; debts: Debt[] }) {
  const [rootExpanded, setRootExpanded] = useState(false);
  const [expandedTypes, setExpandedTypes] = useState<Record<string, boolean>>({});
  const root = accounts.find((account) => account.isGroup && account.role === "debt_root");
  const outstanding = debtAccounts.reduce((sum, account) => sum + Math.max(account.currentBalance, 0), 0);
  const groups = debtTypes.map((type) => {
    const group = accounts.find((account) => account.isGroup && account.role === `debt_type_${type}`);
    const children = group
      ? accounts.filter((account) => !account.isGroup && account.parentAccountId === group.id)
      : debtAccounts.filter((account) => debts.find((debt) => debt.accountId === account.id)?.type === type);
    return { id: group?.id ?? `virtual-${type}`, name: group?.name ?? debtTypeLabel(type), children };
  }).filter((group) => group.children.length > 0);

  return <section className="min-w-0 overflow-hidden rounded-2xl border border-rose-100 bg-white">
    <button type="button" aria-expanded={rootExpanded} onClick={() => setRootExpanded((value) => !value)} className="flex min-h-14 w-full min-w-0 items-center gap-3 px-4 text-left transition hover:bg-rose-50/60">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rose-100 text-rose-700"><Landmark size={19} /></span>
      <span className="min-w-0 flex-1"><span className="block break-words text-sm font-extrabold text-slate-900">{root?.name ?? "Debt"}</span><span className="mt-0.5 block text-xs text-slate-500">{debtAccounts.length} debt accounts · managed from Debt</span></span>
      <span className="shrink-0 text-right"><span className="block text-sm font-extrabold tabular-nums text-rose-600">{formatIdr(outstanding)}</span></span>
      <ChevronDown size={18} className={`shrink-0 text-rose-500 transition ${rootExpanded ? "rotate-180" : ""}`} />
    </button>
    {rootExpanded && <div className="space-y-2 border-t border-rose-100 bg-rose-50/30 p-3">
      {groups.map((group) => {
        const expanded = expandedTypes[group.id] ?? false;
        const subtotal = group.children.reduce((sum, account) => sum + Math.max(account.currentBalance, 0), 0);
        return <div key={group.id} className="min-w-0 overflow-hidden rounded-xl border border-slate-100 bg-white">
          <button type="button" aria-expanded={expanded} onClick={() => setExpandedTypes((current) => ({ ...current, [group.id]: !expanded }))} className="flex min-h-12 w-full min-w-0 items-center gap-3 bg-slate-50 px-3 text-left transition hover:bg-slate-100">
            <span className="ml-2 h-5 w-px shrink-0 bg-rose-200" />
            <span className="min-w-0 flex-1 break-words text-sm font-bold text-slate-800">{group.name}</span>
            <span className="shrink-0 text-xs font-extrabold tabular-nums text-rose-600">{formatIdr(subtotal)}</span>
            <ChevronDown size={16} className={`shrink-0 text-slate-400 transition ${expanded ? "rotate-180" : ""}`} />
          </button>
          {expanded && <div className="space-y-2 border-t border-slate-100 p-2 pl-7">
            {group.children.map((account) => {
              const debt = debts.find((item) => item.accountId === account.id);
              const caption = account.currentBalance <= 0 ? "Paid off" : debt?.dueDate ? `Next payment ${formatShortDate(debt.dueDate)}` : "No schedule set";
              return <div key={account.id} className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-100 bg-white p-3"><AppIcon name={account.icon} color={account.color} size="sm" /><span className="min-w-0 flex-1"><span className="block break-words text-sm font-bold text-slate-900">{debt?.providerName ?? account.name}</span><span className="mt-0.5 block break-words text-xs leading-5 text-slate-500">{caption}</span></span><span className="shrink-0 text-sm font-extrabold tabular-nums text-rose-600">{formatIdr(account.currentBalance)}</span></div>;
            })}
          </div>}
        </div>;
      })}
      <Link href="/debts" className="flex min-h-11 items-center justify-between rounded-xl bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700 transition hover:bg-rose-100">Manage debt <ArrowRight size={17} /></Link>
    </div>}
  </section>;
}

function AccountEditor({ account, onClose }: { account?: Account; onClose: () => void }) {
  const { data, createAccount, updateAccount } = useFinance();
  const linkedDebt = data.debts.some((debt) => debt.accountId === account?.id);
  const [name, setName] = useState(account?.name ?? "");
  const [type, setType] = useState<AccountType>(account?.type ?? "asset");
  const [subtype, setSubtype] = useState<AccountSubtype>(account?.subtype ?? "bank");
  const [financialGroup, setFinancialGroup] = useState<FinancialAccountGroup>(account?.financialGroup ?? "cash_daily");
  const [opening, setOpening] = useState(String(account?.openingBalance ?? 0));
  const [icon, setIcon] = useState<AccountIcon>(account?.icon ?? "wallet");
  const [color, setColor] = useState<AccountColor>(account?.color ?? "emerald");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const visibleSubtypes = type === "asset" ? financialSubtypes : liabilitySubtypes;
  function changeType(next: AccountType) { setType(next); setSubtype(next === "asset" ? "bank" : "credit_card"); }
  async function submit(event: FormEvent) { event.preventDefault(); if (saving) return; setSaving(true); setError(""); try { const draft: AccountDraft = { name, type, subtype, openingBalance: Number(opening), icon, color, ...(type === "asset" ? { financialGroup } : {}) }; if (account) await updateAccount(account.id, draft); else await createAccount(draft); onClose(); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save account."); } finally { setSaving(false); } }
  return <ResponsiveDialog pending={saving} title={account ? "Edit account" : "New account"} onClose={onClose} onSubmit={submit} footer={<><button type="button" onClick={onClose} className={secondaryButton}>Cancel</button><button type="submit" className={primaryButton}>Save account</button></>}>
    <SettingsField label="Name"><input required value={name} onChange={(event) => setName(event.target.value)} /></SettingsField>
    <SettingsField label="Type"><select disabled={linkedDebt} value={type} onChange={(event) => changeType(event.target.value as AccountType)}><option value="asset">Financial Account</option><option value="liability">Liability</option></select></SettingsField>
    {type === "asset" && <SettingsField label="Financial group" hint="Savings is used automatically by Contract Exit Plan."><select value={financialGroup} onChange={(event) => setFinancialGroup(event.target.value as FinancialAccountGroup)}>{financialGroups.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select></SettingsField>}
    <SettingsField label="Subtype" hint={linkedDebt ? "Debt type is managed from the Debt page." : undefined}><select disabled={linkedDebt} value={subtype} onChange={(event) => setSubtype(event.target.value as AccountSubtype)}>{visibleSubtypes.map((item) => <option value={item} key={item}>{item.replaceAll("_", " ")}</option>)}</select></SettingsField>
    <SettingsField label="Opening balance" hint="Changing this corrects the starting balance."><input required type="number" step="1" value={opening} onChange={(event) => setOpening(event.target.value)} /></SettingsField>
    <div className="grid min-w-0 grid-cols-2 gap-3"><SettingsField label="Icon"><select value={icon} onChange={(event) => setIcon(event.target.value as AccountIcon)}>{icons.map((item) => <option key={item}>{item}</option>)}</select></SettingsField><SettingsField label="Color"><select value={color} onChange={(event) => setColor(event.target.value as AccountColor)}>{colors.map((item) => <option key={item}>{item}</option>)}</select></SettingsField></div>
    {error && <p role="alert" className="text-sm font-semibold text-rose-600">{error}</p>}
  </ResponsiveDialog>;
}
