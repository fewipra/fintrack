"use client";

import { Languages, Monitor, Moon, Palette, Sun } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { usePreferences, type AppLocale, type ThemePreference } from "@/lib/preferences";

const themeOptions: Array<{ value: ThemePreference; label: string; icon: typeof Sun }> = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

/** Home-only shortcut. Full settings remain available from the Settings route. */
export function AppearanceMenu() {
  const { theme, locale, setPreferences } = usePreferences();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const menuId = useId();
  useEffect(() => {
    const close = (event: MouseEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", escape); };
  }, []);
  async function choose(patch: { theme?: ThemePreference; locale?: AppLocale }) {
    if (saving) return;
    setSaving(true); setError("");
    try { await setPreferences(patch); }
    catch (reason) {
      const message = reason instanceof Error ? reason.message : "Could not save appearance preference.";
      setError(/update_fintrack_preferences|function.*preferences/i.test(message) ? "Apply the latest Supabase migration to save appearance preferences." : message);
    } finally { setSaving(false); }
  }
  return <div ref={root} className="relative">
    <button type="button" aria-expanded={open} aria-controls={menuId} onClick={() => setOpen((value) => !value)} className="grid h-11 w-11 place-items-center rounded-xl text-slate-500 transition hover:bg-white hover:text-emerald-700" aria-label="Appearance"><Palette size={20} /></button>
    {open && <section id={menuId} aria-label="Appearance preferences" className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-[min(18rem,calc(100vw-2rem))] rounded-2xl border border-slate-100 bg-white p-3 text-slate-900 shadow-[0_18px_44px_-20px_rgba(15,23,42,0.35)]"><p className="px-2 pb-2 text-[11px] font-extrabold uppercase tracking-[0.12em] text-slate-400">Appearance</p><div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-50 p-1">{themeOptions.map((option) => { const Icon = option.icon; const active = option.value === theme; return <button key={option.value} type="button" disabled={saving} onClick={() => void choose({ theme: option.value })} className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-bold transition ${active ? "bg-emerald-700 text-white shadow-sm" : "text-slate-500 hover:bg-white"}`}><Icon size={15} />{option.label}</button>; })}</div><div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-100 px-2 pt-3"><span className="flex items-center gap-2 text-sm font-bold"><Languages size={17} className="text-emerald-700" />Language</span><div className="flex rounded-xl bg-slate-50 p-1"><button type="button" disabled={saving} onClick={() => void choose({ locale: "en" })} className={`min-h-9 rounded-lg px-3 text-xs font-bold ${locale === "en" ? "bg-white text-emerald-700 shadow-sm" : "text-slate-500"}`}>EN</button><button type="button" disabled={saving} onClick={() => void choose({ locale: "id" })} className={`min-h-9 rounded-lg px-3 text-xs font-bold ${locale === "id" ? "bg-white text-emerald-700 shadow-sm" : "text-slate-500"}`}>ID</button></div></div>{error && <p role="alert" className="px-2 pt-3 text-xs font-semibold text-rose-600">{error}</p>}</section>}
  </div>;
}
