"use client";

import { PencilLine, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { AppIcon } from "@/components/app/app-icon";
import { ResponsiveDialog, SettingsField, SettingsPage, dangerButton, primaryButton, secondaryButton } from "@/components/settings/settings-ui";
import { useFinance } from "@/lib/finance/store";
import type { AccountColor, Category, CategoryDraft, CategoryIcon } from "@/lib/finance/types";

const icons: CategoryIcon[] = ["utensils", "car", "shopping-cart", "receipt", "heart", "shopping-bag", "briefcase", "chart"];
const colors: AccountColor[] = ["emerald", "violet", "amber", "blue", "rose"];

export function CategoriesView({ embedded = false }: { embedded?: boolean }) {
  const { data, accounts, deleteCategory, restoreCategory } = useFinance();
  const [editing, setEditing] = useState<Category | null>(null);
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState<Category | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const active = data.categories.filter((category) => !category.isArchived);
  const archived = data.categories.filter((category) => category.isArchived);
  const hasHistory = removing && data.transactions.some((transaction) => transaction.categoryId === removing.id);
  async function remove() { if (!removing || saving) return; setSaving(true); try { await deleteCategory(removing.id); setRemoving(null); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not delete category."); } finally { setSaving(false); } }
  async function restore(id: string) { if (saving) return; setSaving(true); setError(""); try { await restoreCategory(id); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not restore category."); } finally { setSaving(false); } }
  return <SettingsPage embedded={embedded} title="Categories" description="Choose how transactions are grouped and which accounts they use." action={<button onClick={() => setCreating(true)} className={primaryButton}><Plus size={17} />Add</button>}>
    <div className="grid min-w-0 grid-cols-1 gap-3 xl:grid-cols-2">{active.map((category) => <article key={category.id} className="min-w-0 rounded-2xl border border-slate-100 bg-white p-4"><div className="flex min-w-0 items-start gap-3"><AppIcon name={category.icon} color={category.color} size="sm" /><div className="min-w-0 flex-1"><h2 className="break-words text-sm font-bold text-slate-900">{category.name}</h2><p className="mt-1 text-xs capitalize leading-5 text-slate-400">{category.type}</p><p className="mt-1 break-words text-xs leading-5 text-slate-500">{mappingLabel(category, accounts)}</p></div></div><div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3"><button onClick={() => setEditing(category)} className={secondaryButton} aria-label={`Edit ${category.name}`}><PencilLine size={16} />Edit</button><button onClick={() => { setRemoving(category); setError(""); }} className={dangerButton} aria-label={`Delete ${category.name}`}><Trash2 size={16} />Delete</button></div></article>)}</div>
    {active.length === 0 && <p className="rounded-2xl border border-dashed border-slate-200 p-6 text-sm leading-6 text-slate-500">No active categories. Add a category or restore one below.</p>}
    {archived.length > 0 && <section className="min-w-0"><h2 className="text-sm font-extrabold text-slate-700">Archived categories</h2><p className="mt-1 text-xs leading-5 text-slate-500">Kept for past transactions. Restore a category to use it again.</p><div className="mt-3 grid min-w-0 grid-cols-1 gap-3 xl:grid-cols-2">{archived.map((category) => <article key={category.id} className="min-w-0 rounded-2xl border border-dashed border-slate-200 bg-white p-4"><div className="flex min-w-0 items-start gap-3"><AppIcon name={category.icon} color={category.color} size="sm" /><div className="min-w-0 flex-1"><h3 className="break-words text-sm font-bold">{category.name}</h3><p className="mt-1 text-xs capitalize text-slate-400">{category.type}</p></div></div><button disabled={saving} onClick={() => { void restore(category.id); }} className={`${secondaryButton} mt-4 w-full`} aria-label={`Restore ${category.name}`}><RotateCcw size={16} />Restore</button></article>)}</div></section>}
    {error && !removing && <p role="alert" className="text-sm font-semibold text-rose-600">{error}</p>}
    {(creating || editing) && <CategoryEditor category={editing ?? undefined} onClose={() => { setCreating(false); setEditing(null); }} />}
    {removing && <ResponsiveDialog pending={saving} title={hasHistory ? "Archive category?" : "Delete category?"} onClose={() => setRemoving(null)} footer={<><button type="button" onClick={() => setRemoving(null)} className={secondaryButton}>Cancel</button><button type="button" onClick={remove} className={dangerButton}>{hasHistory ? "Archive" : "Delete"}</button></>}><p className="break-words text-sm leading-6 text-slate-600">{hasHistory ? `${removing.name} has past transactions. It will be hidden from new transactions and kept in your history. You can restore it anytime.` : `${removing.name} has no transaction history and will be permanently deleted.`}</p>{error && <p role="alert" className="text-sm font-semibold text-rose-600">{error}</p>}</ResponsiveDialog>}
  </SettingsPage>;
}

function mappingLabel(category: Category, accounts: Array<{ id: string; name: string }>) {
  const name = (id?: string) => accounts.find((account) => account.id === id)?.name ?? "Not selected";
  return category.type === "investment" ? `${name(category.defaultFundingAccountId)} → ${name(category.defaultInvestmentAccountId)}` : name(category.defaultAccountId);
}

export function CategoryEditor({ category, onClose }: { category?: Category; onClose: () => void }) {
  const { accounts, createCategory, updateCategory } = useFinance();
  const [name, setName] = useState(category?.name ?? "");
  const [type, setType] = useState<Category["type"]>(category?.type ?? "expense");
  const [icon, setIcon] = useState<CategoryIcon>(category?.icon ?? "receipt");
  const [color, setColor] = useState<AccountColor>(category?.color ?? "emerald");
  const [accountId, setAccountId] = useState(category?.defaultAccountId ?? "");
  const [funding, setFunding] = useState(category?.defaultFundingAccountId ?? "");
  const [investment, setInvestment] = useState(category?.defaultInvestmentAccountId ?? "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const assets = accounts.filter((account) => account.type === "asset" && !account.isGroup);
  const expenseAccounts = accounts.filter((account) => !account.isGroup && (account.type === "asset" || account.subtype === "credit_card" || account.subtype === "paylater"));
  const fundingAccounts = assets.filter((account) => account.subtype !== "investment");
  const investmentAccounts = assets.filter((account) => account.subtype === "investment");
  function changeType(next: Category["type"]) { setType(next); setAccountId(""); setFunding(""); setInvestment(""); setError(""); }
  async function submit(event: FormEvent) { event.preventDefault(); if (saving) return; setSaving(true); setError(""); try { const draft: CategoryDraft = { name, type, icon, color, defaultAccountId: type === "investment" ? undefined : accountId || undefined, defaultFundingAccountId: type === "investment" ? funding || undefined : undefined, defaultInvestmentAccountId: type === "investment" ? investment || undefined : undefined }; if (category) await updateCategory(category.id, draft); else await createCategory(draft); onClose(); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save category."); } finally { setSaving(false); } }
  return <ResponsiveDialog pending={saving} title={category ? "Edit category" : "New category"} onClose={onClose} onSubmit={submit} footer={<><button type="button" onClick={onClose} className={secondaryButton}>Cancel</button><button type="submit" className={primaryButton}>Save category</button></>}>
    <SettingsField label="Name"><input required value={name} onChange={(event) => setName(event.target.value)} placeholder="Example: Education" /></SettingsField>
    <SettingsField label="Type"><select value={type} onChange={(event) => changeType(event.target.value as Category["type"])}><option value="expense">Expense</option><option value="income">Income</option><option value="investment">Investment</option></select></SettingsField>
    <div className="grid min-w-0 grid-cols-2 gap-3"><SettingsField label="Icon"><select value={icon} onChange={(event) => setIcon(event.target.value as CategoryIcon)}>{icons.map((item) => <option key={item}>{item}</option>)}</select></SettingsField><SettingsField label="Color"><select value={color} onChange={(event) => setColor(event.target.value as AccountColor)}>{colors.map((item) => <option key={item}>{item}</option>)}</select></SettingsField></div>
    {type === "investment" ? <><SettingsField label="Default funding account"><AccountOptions value={funding} onChange={setFunding} accounts={fundingAccounts} /></SettingsField><SettingsField label="Default investment account"><AccountOptions value={investment} onChange={setInvestment} accounts={investmentAccounts} /></SettingsField></> : <SettingsField label={type === "income" ? "Default destination account" : "Default source account"} hint="You can choose a different account when adding a transaction."><AccountOptions value={accountId} onChange={setAccountId} accounts={type === "income" ? assets : expenseAccounts} /></SettingsField>}
    {error && <p role="alert" className="text-sm font-semibold text-rose-600">{error}</p>}
  </ResponsiveDialog>;
}

function AccountOptions({ value, onChange, accounts }: { value: string; onChange: (value: string) => void; accounts: Array<{ id: string; name: string }> }) { return <select value={value} onChange={(event) => onChange(event.target.value)}><option value="">Not set</option>{accounts.map((account) => <option value={account.id} key={account.id}>{account.name}</option>)}</select>; }
