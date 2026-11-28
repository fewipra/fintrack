"use client";

import Link from "next/link";
import { ChartNoAxesCombined, CirclePlus, House, Landmark, LogOut, ReceiptText, Settings, ShieldAlert, WalletCards } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { BalanceVisibility } from "@/components/finance/balance-visibility";
import { FinTrackMark } from "@/components/fintrack-mark";
import { useFinance } from "@/lib/finance/store";
import { useAuth } from "@/lib/auth";
import { ConnectionProblem, LoadingSession } from "@/components/auth/auth-status";
import { ProductTour } from "@/components/onboarding/product-tour";

const navigation = [
  { href: "/dashboard", label: "Home", icon: House },
  { href: "/activity", label: "Activity", icon: ReceiptText },
  { href: "/add", label: "Add", icon: CirclePlus, action: true },
  { href: "/debts", label: "Debt", icon: Landmark },
  { href: "/accounts", label: "Accounts", icon: WalletCards },
  { href: "/insights", label: "Insights", icon: ChartNoAxesCombined },
  { href: "/exit-plan", label: "Exit Plan", icon: ShieldAlert },
];
const mobileNavigation = navigation.filter((item) => item.href !== "/accounts" && item.href !== "/exit-plan");

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  return <BalanceVisibility key={user?.id}><ShellContent>{children}</ShellContent></BalanceVisibility>;
}

function ShellContent({ children }: { children: React.ReactNode }) {
  const { user, signOut, status: authStatus, error: authError, refreshUser } = useAuth();
  const [signOutError, setSignOutError] = useState("");
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const cycle = searchParams.get("cycle");
  const navigationHref = (href: string) => cycle && (href === "/dashboard" || href === "/activity") ? `${href}?cycle=${encodeURIComponent(cycle)}` : href;

  const { status, error, refresh } = useFinance();
  useEffect(() => {
    if (authStatus !== "ready") return;
    if (!user) router.replace("/login");
    else if (!user.onboarding.completed && pathname !== "/setup") router.replace("/setup");
    else if (user.onboarding.completed && pathname === "/setup") router.replace("/dashboard");
  }, [authStatus, pathname, router, user]);
  if (authStatus === "error") return <ConnectionProblem message={authError ?? "Could not restore your session."} onRetry={() => { void refreshUser().catch(() => undefined); }} />;
  if (authStatus === "loading" || !user || status === "loading") return <LoadingSession />;
  if (status === "error") return <ConnectionProblem message={error ?? "Could not load your workspace."} onRetry={() => { void refresh(); }} />;
  if (pathname === "/setup") return <main className="ios-safe-top min-h-dvh min-w-0 bg-[#f8faf9] pt-[env(safe-area-inset-top)]">{children}</main>;
  if (!user.onboarding.completed) return <LoadingSession />;
  async function logout() {
    try { await signOut(); router.replace("/"); router.refresh(); }
    catch (reason) { setSignOutError(reason instanceof Error ? reason.message : "Could not sign out."); }
  }

  return (
    <div className="min-h-dvh bg-[#f8faf9] text-slate-950">
      <aside data-product-tour="navigation" className="fixed inset-y-0 left-0 z-30 hidden w-72 flex-col border-r border-slate-100 bg-white px-5 py-7 lg:flex">
        <FinTrackMark />
        <nav className="mt-12 space-y-2" aria-label="Main navigation">
          {navigation.map(({ href, label, icon: Icon, action }) => {
            const active = pathname === href;
            return <Link key={href} href={navigationHref(href)} className={`flex h-12 items-center gap-3 rounded-2xl px-4 text-sm font-bold transition ${active ? "bg-emerald-50 text-emerald-700" : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"}`}>
              <span className={`grid h-8 w-8 place-items-center rounded-xl ${action ? "bg-emerald-700 text-white" : active ? "bg-emerald-100" : "bg-slate-100"}`}><Icon size={17} strokeWidth={2.3} /></span>{label}
            </Link>;
          })}
        </nav>
        <div className="mt-auto rounded-3xl bg-emerald-950 p-5 text-white">
          <p className="text-xs font-bold tracking-[0.14em] text-emerald-300">YOUR WORKSPACE</p>
          <p className="mt-2 text-sm leading-5 text-emerald-50">Your financial data is saved privately to your account.</p>
        </div>
        <div className="mt-5 flex items-center gap-3 px-2">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-emerald-100 text-sm font-extrabold text-emerald-800">{user.name.slice(0, 1).toUpperCase()}</span>
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{user.name}</p><p className="truncate text-xs text-slate-400">{user.email}</p></div>
          <button type="button" onClick={logout} className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-rose-600" aria-label="Sign out"><LogOut size={17} /></button>
        </div>
      </aside>

      <main className="ios-safe-top min-h-dvh min-w-0 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)] lg:pl-72 lg:pb-0 lg:pt-0">{(error || signOutError) && <p role="alert" className="bg-amber-50 px-5 py-3 text-sm text-amber-900">{error ?? signOutError}</p>}{children}</main>

      <nav data-product-tour="navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-100 bg-white/95 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur lg:hidden" aria-label="Main navigation">
        <div className="mx-auto grid max-w-md grid-cols-5 items-end">
          {mobileNavigation.map(({ href, label, icon: Icon, action }) => {
            const active = pathname === href;
            if (action) return <Link key={href} href={navigationHref(href)} className="-mt-7 flex flex-col items-center gap-1 text-[10px] font-bold text-slate-500"><span className="grid h-14 w-14 place-items-center rounded-full border-4 border-[#f8faf9] bg-emerald-700 text-white shadow-[0_10px_20px_-8px_rgba(4,120,87,0.65)]"><Icon size={25} strokeWidth={2.5} /></span>{label}</Link>;
            return <Link key={href} href={navigationHref(href)} className={`flex flex-col items-center gap-1 py-1 text-[10px] font-bold transition ${active ? "text-emerald-700" : "text-slate-400"}`}><Icon size={19} strokeWidth={2.1} /><span>{label}</span></Link>;
          })}
        </div>
      </nav>
      <ProductTour />
    </div>
  );
}

export function PageHeader({ title, action }: { title: string; action?: React.ReactNode }) {
  const pathname = usePathname();
  return <header className="flex min-w-0 flex-wrap items-center justify-between gap-3"><h1 className="min-w-0 text-2xl font-extrabold tracking-[-0.045em] text-slate-950">{title}</h1><div className="flex shrink-0 items-center gap-1">{action}{!pathname.startsWith("/settings") && <Link href="/settings" className="grid h-11 w-11 place-items-center rounded-xl text-slate-500 hover:bg-slate-100" aria-label="Settings"><Settings size={20} /></Link>}</div></header>;
}

