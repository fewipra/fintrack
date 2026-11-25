"use client";

import { Eye, EyeOff } from "lucide-react";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { formatIdr } from "@/lib/finance/format";
import { usePreferences } from "@/lib/preferences";

const BalanceContext = createContext({ visible: false, toggle: () => {} });

export function BalanceVisibility({ children }: { children: ReactNode }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const hide = () => setVisible(false);
    const onVisibilityChange = () => { if (document.hidden) hide(); };
    const onPageShow = (event: PageTransitionEvent) => { if (event.persisted) hide(); };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", onPageShow);
      // Next can preserve page state while disconnecting a route's effects.
      hide();
    };
  }, []);
  return <BalanceContext.Provider value={{ visible, toggle: () => setVisible(current => !current) }}>{children}</BalanceContext.Provider>;
}

export function BalanceToggle() {
  const { visible, toggle } = useContext(BalanceContext);
  const { locale } = usePreferences();
  const label = locale === "id"
    ? (visible ? "Sembunyikan saldo" : "Tampilkan saldo")
    : (visible ? "Hide balances" : "Show balances");
  const Icon = visible ? EyeOff : Eye;
  return <button type="button" onClick={toggle} aria-label={label} title={label}
    className="inline-grid size-11 shrink-0 place-items-center rounded-full hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-current">
    <Icon size={19} aria-hidden="true" />
  </button>;
}

export function BalanceAmount({ value, prefix = "" }: { value: number; prefix?: string }) {
  const { visible } = useContext(BalanceContext);
  const { locale } = usePreferences();
  if (visible) return <>{prefix}{formatIdr(value)}</>;
  return <><span aria-hidden="true">••••••</span><span className="sr-only">{locale === "id" ? "Nominal tersembunyi" : "Amount hidden"}</span></>;
}
