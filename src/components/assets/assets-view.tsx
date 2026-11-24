"use client";

import { Car, CircleDollarSign, Laptop, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";

import { PageHeader } from "@/components/app/app-shell";
import { ContextTip } from "@/components/onboarding/product-tour";
import { formatIdr } from "@/lib/finance/format";
import { useFinance } from "@/lib/finance/store";
import type { PersonalAsset, PersonalAssetDraft, PersonalAssetType } from "@/lib/finance/types";
import { dangerButton, primaryButton, ResponsiveDialog, secondaryButton, SettingsField, SettingsPage } from "@/components/settings/settings-ui";

const types: Array<{ value: PersonalAssetType; label: string; icon: typeof Car }> = [
  { value: "vehicle", label: "Vehicle", icon: Car }, { value: "gadget", label: "Gadget", icon: Laptop }, { value: "other", label: "Other", icon: MoreHorizontal },
];
const digits = (value: string) => value.replace(/\D/g, "");
const formatInput = (value: string) => digits(value).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const valueInput = (value: number) => value ? formatInput(String(value)) : "";

type DraftState = { name: string; type: PersonalAssetType; marketValue: string; liquidationValue: string; isLiquidatable: boolean; status: "active" | "disposed" };
function toDraft(asset?: PersonalAsset): DraftState {
  return asset ? { name: asset.name, type: asset.type, marketValue: valueInput(asset.marketValue), liquidationValue: valueInput(asset.liquidationValue), isLiquidatable: asset.isLiquidatable, status: asset.status } : { name: "", type: "vehicle", marketValue: "", liquidationValue: "", isLiquidatable: false, status: "active" };
}

export function AssetsView({ embedded = false, settings = false }: { embedded?: boolean; settings?: boolean }) {
  const { data, createPersonalAsset, updatePersonalAsset, deletePersonalAsset, disposePersonalAsset } = useFinance();
  const [editing, setEditing] = useState<PersonalAsset | null | "new">(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = data.personalAssets.filter((asset) => asset.status === "active");
  const disposed = data.personalAssets.filter((asset) => asset.status === "disposed");
  const totals = useMemo(() => ({ market: active.reduce((sum, asset) => sum + asset.marketValue, 0), liquidation: active.filter((asset) => asset.isLiquidatable).reduce((sum, asset) => sum + asset.liquidationValue, 0) }), [active]);
  async function remove(asset: PersonalAsset) {
    const message = asset.status === "active" ? `Delete ${asset.name}? This removes it from Insights and cannot be undone.` : `Delete ${asset.name} permanently?`;
    if (!window.confirm(message)) return;
    try { setPending(true); setError(null); await deletePersonalAsset(asset.id); } catch (reason) { setError(reason instanceof Error ? reason.message : "Asset could not be deleted."); } finally { setPending(false); }
  }
  async function markDisposed(asset: PersonalAsset) {
    if (!window.confirm(`Mark ${asset.name} as no longer owned? This removes it from reports and does not add money to any account.`)) return;
    try { setPending(true); setError(null); await disposePersonalAsset(asset.id); } catch (reason) { setError(reason instanceof Error ? reason.message : "Asset status could not be updated."); } finally { setPending(false); }
  }
  const addAction = <button type="button" onClick={() => { setError(null); setEditing("new"); }} className={primaryButton}><Plus size={18} />Add asset</button>;
  const content = <>
    {!embedded && <ContextTip tip="assets" title="Personal assets are not spending accounts">Track a vehicle, gadget, or other property here for Net Worth and Exit Plan. They cannot be used to pay for transactions.</ContextTip>}
    {error && <p role="alert" className="mt-4 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700">{error}</p>}
    <section className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2"><Summary label="Active asset value" value={totals.market} tone="emerald" /><Summary label="Potential liquidation" value={totals.liquidation} tone="amber" /></section>
    <section className="mt-7"><div className="flex items-end justify-between gap-3"><div><h2 className="text-base font-extrabold">Active assets</h2><p className="mt-1 text-xs text-slate-400">Included in your current Net Worth.</p></div><span className="text-xs font-bold text-slate-400">{active.length} item{active.length === 1 ? "" : "s"}</span></div>
      <div className="mt-4 grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">{active.length ? active.map((asset) => <AssetCard key={asset.id} asset={asset} onEdit={() => { setError(null); setEditing(asset); }} onDispose={() => void markDisposed(asset)} onDelete={() => void remove(asset)} pending={pending} />) : <EmptyAssets onAdd={() => setEditing("new")} />}</div>
    </section>
    {disposed.length > 0 && <section className="mt-8"><h2 className="text-base font-extrabold">No longer owned</h2><p className="mt-1 text-xs text-slate-400">Kept for reference only and excluded from reports.</p><div className="mt-4 grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">{disposed.map((asset) => <AssetCard key={asset.id} asset={asset} onEdit={() => { setError(null); setEditing(asset); }} onDelete={() => void remove(asset)} pending={pending} />)}</div></section>}
    {editing && <AssetEditor key={editing === "new" ? "new" : editing.id} asset={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} onSave={async (draft) => { setPending(true); try { if (editing === "new") await createPersonalAsset(draft); else await updatePersonalAsset(editing.id,draft); setEditing(null); } finally { setPending(false); } }} pending={pending} />}
  </>;
  if (embedded) return <section className="min-w-0"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-extrabold">Personal assets</h2><p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">Track things you own separately from your financial accounts.</p></div>{addAction}</div>{content}</section>;
  if (settings) return <SettingsPage title="Personal assets" description="Track the market value of things you own separately from your financial accounts." action={addAction}>{content}</SettingsPage>;
  return <div className="mx-auto w-full max-w-5xl px-4 py-5 sm:px-6 lg:px-10 lg:py-10"><PageHeader title="Personal assets" action={addAction} /><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Track the market value of things you own. Mark an asset liquidatable only when you would realistically consider selling it in an emergency.</p>{content}</div>;
}

function AssetCard({ asset, onEdit, onDispose, onDelete, pending }: { asset: PersonalAsset; onEdit: () => void; onDispose?: () => void; onDelete: () => void; pending: boolean }) {
  const type = types.find((item) => item.value === asset.type)!; const Icon = type.icon;
  return <article className="min-w-0 rounded-3xl border border-slate-100 bg-white p-4 shadow-[0_14px_35px_-30px_rgba(15,23,42,0.35)]"><div className="grid min-w-0 grid-cols-[2.75rem_minmax(0,1fr)] gap-3"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-emerald-50 text-emerald-700"><Icon size={21} /></span><div className="min-w-0"><div className="flex min-w-0 flex-wrap items-center gap-2"><h3 className="break-words text-sm font-extrabold">{asset.name}</h3><span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">{type.label}</span></div><p className="mt-1 text-xs text-slate-400">Market value <span className="font-bold text-slate-600">{formatIdr(asset.marketValue)}</span></p>{asset.isLiquidatable && <p className="mt-1 text-xs font-bold text-amber-700">Liquidation estimate {formatIdr(asset.liquidationValue)}</p>}</div></div><div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 sm:grid-cols-3"><button disabled={pending} type="button" onClick={onEdit} className={secondaryButton}><Pencil size={16} />Edit</button>{onDispose && <button disabled={pending} type="button" onClick={onDispose} className={secondaryButton}><CircleDollarSign size={16} />No longer owned</button>}<button disabled={pending} type="button" onClick={onDelete} className={`${dangerButton} ${onDispose ? "col-span-2 sm:col-span-1" : ""}`}><Trash2 size={16} />Delete</button></div></article>;
}

function AssetEditor({ asset, onClose, onSave, pending }: { asset?: PersonalAsset; onClose: () => void; onSave: (draft: PersonalAssetDraft) => Promise<void>; pending: boolean }) {
  const [draft, setDraft] = useState<DraftState>(() => toDraft(asset)); const [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setError(null); try { await onSave({ name: draft.name, type: draft.type, marketValue: Number(digits(draft.marketValue)), liquidationValue: Number(digits(draft.liquidationValue)), isLiquidatable: draft.isLiquidatable, status: draft.status }); } catch (reason) { setError(reason instanceof Error ? reason.message : "Asset could not be saved."); } }
  return <ResponsiveDialog title={asset ? "Edit asset" : "Add asset"} onClose={onClose} onSubmit={submit} pending={pending} footer={<><button type="button" className={secondaryButton} onClick={onClose}>Cancel</button><button type="submit" className={primaryButton}>Save asset</button></>}>
    <SettingsField label="Asset name"><input required value={draft.name} onChange={(event) => setDraft((value) => ({ ...value, name: event.target.value }))} placeholder="Example: Honda Scoopy" /></SettingsField>
    <SettingsField label="Type"><select value={draft.type} onChange={(event) => setDraft((value) => ({ ...value, type: event.target.value as PersonalAssetType }))}>{types.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></SettingsField>
    <SettingsField label="Current market value" hint="The value shown in Net Worth."><input required inputMode="numeric" value={formatInput(draft.marketValue)} onChange={(event) => setDraft((value) => ({ ...value, marketValue: formatInput(event.target.value) }))} placeholder="0" /></SettingsField>
    <label className="flex min-h-11 items-start gap-3 rounded-2xl bg-amber-50 p-4 text-sm font-bold text-amber-900"><input className="mt-1 h-4 w-4 shrink-0 accent-emerald-700" type="checkbox" checked={draft.isLiquidatable} onChange={(event) => setDraft((value) => ({ ...value, isLiquidatable: event.target.checked }))} /><span>Eligible for liquidation<span className="mt-1 block text-xs font-normal leading-5 text-amber-800">Include its conservative sale value as separate coverage when Exit Plan is negative.</span></span></label>
    {draft.isLiquidatable && <SettingsField label="Conservative liquidation value" hint="Must not exceed the current market value."><input required inputMode="numeric" value={formatInput(draft.liquidationValue)} onChange={(event) => setDraft((value) => ({ ...value, liquidationValue: formatInput(event.target.value) }))} placeholder="0" /></SettingsField>}
    {asset && <SettingsField label="Status"><select value={draft.status} onChange={(event) => setDraft((value) => ({ ...value, status: event.target.value as DraftState["status"] }))}><option value="active">Active</option><option value="disposed">No longer owned</option></select></SettingsField>}
    {error && <p role="alert" className="rounded-2xl bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700">{error}</p>}
  </ResponsiveDialog>;
}
function Summary({ label, value, tone }: { label: string; value: number; tone: "emerald" | "amber" }) { return <div className={`rounded-2xl p-4 ${tone === "emerald" ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}><p className="text-[11px] font-bold uppercase tracking-wide opacity-70">{label}</p><p className="mt-1 break-words text-lg font-extrabold tabular-nums tracking-[-0.04em]">{formatIdr(value)}</p></div>; }
function EmptyAssets({ onAdd }: { onAdd: () => void }) { return <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-6 text-center md:col-span-2"><p className="font-extrabold">No personal assets yet</p><p className="mt-1 text-sm text-slate-500">Add a vehicle, gadget, or another item you own.</p><button type="button" onClick={onAdd} className={`mt-4 ${primaryButton}`}><Plus size={17} />Add asset</button></div>; }
