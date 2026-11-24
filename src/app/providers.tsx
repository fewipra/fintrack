"use client";

import { AuthProvider } from "@/lib/auth";
import { FinanceProvider } from "@/lib/finance/store";
import { PreferencesProvider } from "@/lib/preferences";
import type { UserPreferences } from "@/lib/preferences-data";

export function AppProviders({ children, initialPreferences }: { children: React.ReactNode; initialPreferences?: UserPreferences }) {
  return <AuthProvider><PreferencesProvider initialPreferences={initialPreferences}><FinanceProvider>{children}</FinanceProvider></PreferencesProvider></AuthProvider>;
}
