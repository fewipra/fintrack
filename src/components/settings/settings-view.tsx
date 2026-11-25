"use client";

import { CalendarDays, ChevronRight, CirclePlay, KeyRound, LogOut, ShieldAlert, Tags, UserRound, WalletCards } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ResponsiveDialog, SettingsField, SettingsMenuRow, SettingsPage, dangerButton, primaryButton, secondaryButton } from "@/components/settings/settings-ui";
import { getFinancialPeriod } from "@/lib/finance/calculations";
import { useFinance } from "@/lib/finance/store";
import { useAuth } from "@/lib/auth";

export function SettingsView() {
  const { data, accounts, resetTransactions } = useFinance();
  const { user, signOut, updateProductTour, changePassword } = useAuth();
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [passwordDialog, setPasswordDialog] = useState(false);
  const [passwords, setPasswords] = useState({ current: "", next: "", confirm: "" });
  const [passwordError, setPasswordError] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [resetDialog, setResetDialog] = useState(false);
  const [resetConfirmation, setResetConfirmation] = useState("");
  const [resetError, setResetError] = useState("");
  const [resetting, setResetting] = useState(false);
  async function logout() { if (saving) return; setSaving(true); try { await signOut(); router.replace("/"); router.refresh(); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not sign out."); } finally { setSaving(false); } }
  async function replayTour() { if (saving) return; setSaving(true); setError(""); try { await updateProductTour("in_progress", 1); router.push("/dashboard"); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not start the quick tour."); } finally { setSaving(false); } }
  async function submitPassword(event: FormEvent) { event.preventDefault(); if (changingPassword) return; setPasswordError(""); setChangingPassword(true); try { await changePassword(passwords.current, passwords.next, passwords.confirm); setPasswords({ current: "", next: "", confirm: "" }); setPasswordDialog(false); } catch (reason) { setPasswordError(reason instanceof Error ? reason.message : "Could not change password."); } finally { setChangingPassword(false); } }
  async function reset() { if (resetting || resetConfirmation !== "DELETE") return; setResetting(true); setResetError(""); try { await resetTransactions(); setResetConfirmation(""); setResetDialog(false); } catch (reason) { setResetError(reason instanceof Error ? reason.message : "Could not reset transactions."); } finally { setResetting(false); } }
  return <SettingsPage title="Settings" back={false} description="Make FinTrack work your way.">
    {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
    <MenuGroup title="Profile"><div className="flex min-w-0 items-center gap-3 border-b border-slate-100 px-4 py-4"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-emerald-100 text-base font-extrabold text-emerald-800">{user?.name.slice(0, 1).toUpperCase() ?? "U"}</span><span className="min-w-0"><span className="block truncate text-sm font-extrabold text-slate-900">{user?.name ?? "Your profile"}</span><span className="mt-1 block truncate text-xs text-slate-500">{user?.email}</span></span></div><SettingsMenuRow href="/settings/profile" icon={UserRound} title="User Profile" detail="Name and email address" /><button type="button" onClick={() => { setPasswordError(""); setPasswordDialog(true); }} className="flex min-h-14 w-full min-w-0 items-center gap-3 px-4 text-left transition hover:bg-emerald-50/50"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><KeyRound size={19} /></span><span className="min-w-0 flex-1"><span className="block text-sm font-bold text-slate-900">Change Password</span><span className="mt-1 block text-xs leading-5 text-slate-500">Update your sign-in password.</span></span><ChevronRight size={18} className="shrink-0 text-slate-400" /></button><button type="button" onClick={() => { setResetError(""); setResetConfirmation(""); setResetDialog(true); }} className="flex min-h-14 w-full min-w-0 items-center gap-3 px-4 text-left transition hover:bg-rose-50"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-600"><ShieldAlert size={19} /></span><span className="min-w-0 flex-1"><span className="block text-sm font-bold text-slate-900">Data & Privacy</span><span className="mt-1 block text-xs leading-5 text-slate-500">Reset financial transaction history.</span></span><ChevronRight size={18} className="shrink-0 text-slate-400" /></button></MenuGroup>
    <MenuGroup title="Finance"><SettingsMenuRow href="/settings/cycle" icon={CalendarDays} title="Financial Cycle" detail={data.settings.cycleMode === "calendar_month" ? "Calendar month" : `Pay cycle · payday ${data.settings.payday}`} /><SettingsMenuRow href="/settings/accounts" icon={WalletCards} title="Accounts" detail={`${accounts.filter((account) => !account.isGroup).length} accounts · balances, types, and appearance`} /><SettingsMenuRow href="/settings/categories" icon={Tags} title="Categories & Mapping" detail={`${data.categories.filter((category) => !category.isArchived).length} active categories · default accounts`} /><SettingsMenuRow href="/settings/assets" icon={WalletCards} title="Personal Assets" detail={`${data.personalAssets.filter((asset) => asset.status === "active").length} active assets · net worth and exit plan`} /></MenuGroup>
    <MenuGroup title="Help"><button type="button" disabled={saving} onClick={replayTour} className="flex min-h-14 w-full min-w-0 items-center gap-3 px-4 text-left transition hover:bg-emerald-50/50"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><CirclePlay size={19} /></span><span className="min-w-0 flex-1"><span className="block text-sm font-bold text-slate-900">Replay quick tour</span><span className="mt-1 block break-words text-xs leading-5 text-slate-500">See the key FinTrack areas again.</span></span></button></MenuGroup>
    <button type="button" disabled={saving} onClick={logout} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-rose-100 bg-white px-4 py-3 text-sm font-bold text-rose-600 hover:bg-rose-50"><LogOut size={18} />Sign Out</button>
    {passwordDialog && <ResponsiveDialog pending={changingPassword} title="Change password" onClose={() => setPasswordDialog(false)} onSubmit={submitPassword} footer={<><button type="button" onClick={() => setPasswordDialog(false)} className={secondaryButton}>Cancel</button><button type="submit" className={primaryButton}>Update password</button></>}><p className="text-sm leading-6 text-slate-500">Use at least 8 characters. Your current password is required for verification.</p>{([{ key: "current", label: "Current password", complete: "current-password" }, { key: "next", label: "New password", complete: "new-password" }, { key: "confirm", label: "Confirm new password", complete: "new-password" }] as const).map((field) => <SettingsField key={field.key} label={field.label}><input required type="password" autoComplete={field.complete} value={passwords[field.key]} onChange={(event) => setPasswords((current) => ({ ...current, [field.key]: event.target.value }))} /></SettingsField>)}{passwordError && <p role="alert" className="text-sm font-semibold text-rose-600">{passwordError}</p>}</ResponsiveDialog>}
    {resetDialog && <ResponsiveDialog pending={resetting} title="Reset all transactions?" onClose={() => setResetDialog(false)} footer={<><button type="button" onClick={() => setResetDialog(false)} className={secondaryButton}>Cancel</button><button type="button" disabled={resetConfirmation !== "DELETE"} onClick={() => void reset()} className={dangerButton}>Reset transactions</button></>}><p className="text-sm leading-6 text-slate-600">This cannot be undone. Type <strong>DELETE</strong> to permanently remove all transaction history and ledger entries. Your profile, accounts, categories, debts, assets, and settings stay intact.</p><SettingsField label="Confirmation"><input autoComplete="off" value={resetConfirmation} onChange={(event) => setResetConfirmation(event.target.value)} placeholder="Type DELETE" /></SettingsField>{resetError && <p role="alert" className="text-sm font-semibold text-rose-600">{resetError}</p>}</ResponsiveDialog>}
  </SettingsPage>;
}

function MenuGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="min-w-0"><h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-[0.12em] text-slate-400">{title}</h2><div className="min-w-0 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-100 bg-white">{children}</div></section>;
}

export function FinancialCycleSettingsView() {
  const { data, updateFinanceSettings } = useFinance();
  const [mode, setMode] = useState(data.settings.cycleMode);
  const [payday, setPayday] = useState(String(data.settings.payday ?? 25));
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const preview = getFinancialPeriod({ ...data.settings, cycleMode: mode, payday: Number(payday) || 25, cycleStarts: Number(payday) === data.settings.payday ? data.settings.cycleStarts : undefined }, data.referenceDate);
  async function submit(event: FormEvent) { event.preventDefault(); if (saving) return; setSaving(true); setError(""); try { await updateFinanceSettings({ cycleMode: mode, payday: mode === "pay_cycle" ? Number(payday) : undefined }); setSaved(true); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save cycle."); } finally { setSaving(false); } }
  return <SettingsPage title="Financial Cycle" description="Choose the period used for your income and spending overview."><form onSubmit={submit} className="space-y-5 rounded-2xl border border-slate-100 bg-white p-4 sm:p-5">
    <fieldset className="space-y-3"><legend className="mb-3 text-sm font-bold">Cycle mode</legend>{([{ value: "calendar_month", label: "Calendar month", detail: "From the 1st to the last day of each month." }, { value: "pay_cycle", label: "Pay cycle", detail: "Starts on payday. Weekend paydays move back to Friday." }] as const).map((option) => <label key={option.value} className={`flex min-w-0 items-start gap-3 rounded-xl border p-4 ${mode === option.value ? "border-emerald-400 bg-emerald-50" : "border-slate-200"}`}><input type="radio" name="cycle-mode" value={option.value} checked={mode === option.value} onChange={() => { setMode(option.value); setSaved(false); }} className="mt-1 h-4 w-4 shrink-0 accent-emerald-700" /><span className="min-w-0"><span className="block text-sm font-bold">{option.label}</span><span className="mt-1 block text-xs leading-5 text-slate-500">{option.detail}</span></span></label>)}</fieldset>
    {mode === "pay_cycle" && <SettingsField label="Payday" hint="Day of the month, from 1 to 28."><input required type="number" min="1" max="28" value={payday} onChange={(event) => { setPayday(event.target.value); setSaved(false); }} /></SettingsField>}
    <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs font-bold text-slate-400">CURRENT PERIOD PREVIEW</p><p className="mt-2 break-words text-sm font-bold">{preview.label}</p></div>
    {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}{saved && <StatusMessage>Financial cycle updated.</StatusMessage>}<button disabled={saving} className={`${primaryButton} w-full sm:w-auto`}>Save cycle</button>
  </form></SettingsPage>;
}

export function ProfileSettingsView() {
  const { user, updateProfile } = useAuth();
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent) { event.preventDefault(); if (saving) return; setSaving(true); setError(""); try { setMessage(await updateProfile(name.trim(), email.trim())); setSaved(true); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save profile."); } finally { setSaving(false); } }
  return <SettingsPage title="User Profile" description="Keep your identity and contact details up to date."><section className="rounded-3xl border border-emerald-100 bg-gradient-to-br from-emerald-50 to-white p-5"><div className="flex min-w-0 items-center gap-4"><span className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-emerald-700 text-2xl font-extrabold text-white">{user?.name.slice(0, 1).toUpperCase() ?? "U"}</span><span className="min-w-0"><span className="block truncate text-lg font-extrabold text-slate-900">{user?.name}</span><span className="mt-1 block truncate text-sm text-slate-500">{user?.email}</span></span></div></section><form onSubmit={submit} className="space-y-5 rounded-2xl border border-slate-100 bg-white p-4 sm:p-5"><h2 className="text-base font-extrabold">Personal information</h2><SettingsField label="Display name"><input required autoComplete="name" value={name} onChange={(event) => { setName(event.target.value); setSaved(false); }} /></SettingsField><SettingsField label="Email"><input required type="email" autoComplete="email" value={email} onChange={(event) => { setEmail(event.target.value); setSaved(false); }} /></SettingsField>{error && <p role="alert" className="text-sm text-rose-600">{error}</p>}{saved && <StatusMessage>{message}</StatusMessage>}<button disabled={saving} className={`${primaryButton} w-full sm:w-auto`}>Save changes</button></form></SettingsPage>;
}

function StatusMessage({ children }: { children: React.ReactNode }) { return <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">{children}</p>; }
