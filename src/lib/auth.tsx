"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { getSupabaseConfig } from "@/lib/supabase/config";
import type { OnboardingState } from "@/lib/finance/types";
import type { AppLocale, ThemePreference, UserPreferences } from "@/lib/preferences-data";

export type ProductTourStatus = "not_started" | "in_progress" | "completed" | "skipped";
export type AuthUser = { id: string; email: string; name: string; onboarding: OnboardingState; productTour: { status: ProductTourStatus; step: 0 | 1 | 2 | 3 | 4; dismissedTips: string[] }; theme: ThemePreference; locale: AppLocale };
type AuthValue = {
  user: AuthUser | null; status: "loading" | "ready" | "error"; error: string | null; configured: boolean;
  signIn: (email: string, password: string) => Promise<AuthUser | null>;
  register: (name: string, email: string, password: string) => Promise<AuthUser | null>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<AuthUser | null>;
  updateProfile: (name: string, email: string) => Promise<string>;
  updatePreferences: (preferences: UserPreferences) => Promise<void>;
  changePassword: (current: string, next: string, confirmation: string) => Promise<void>;
  updateProductTour: (status: ProductTourStatus, step?: 0 | 1 | 2 | 3 | 4) => Promise<void>;
  dismissProductTip: (tip: "debt" | "insights" | "assets") => Promise<void>;
};
const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const configured = getSupabaseConfig().configured;
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthValue["status"]>("loading");
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const refreshUser = useCallback(async () => {
    if (!configured) { setStatus("ready"); return null; }
    const current = ++generation.current;
    const client = getSupabaseBrowserClient();
    const { data: { user: authenticated }, error: authError } = await client.auth.getUser();
    if (authError && authError.name !== "AuthSessionMissingError" && ![400,401,403].includes(authError.status ?? 0)) throw new Error("Could not reach authentication. Check your connection and try again.");
    if (!authenticated) { if (current === generation.current) { setUser(null); setStatus("ready"); setError(null); } return null; }
    const { data: session, error: sessionError } = await client.rpc("get_session_status");
    if (sessionError) throw new Error("Could not validate your session. Apply the Supabase migration and check your connection.");
    if (!session?.valid) {
      if (current !== generation.current) return null;
      await client.auth.signOut({ scope: "local" });
      setUser(null);
      setStatus("ready");
      setError("Your 30-day session has expired. Please sign in again.");
      return null;
    }
    const { data: profile, error: profileError } = await client.rpc("bootstrap_fintrack", { p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    if (profileError) throw new Error(profileError.message);
    const { data: state, error: stateError } = await client.rpc("get_fintrack_user_state");
    if (stateError) throw new Error(stateError.message);
    const status: ProductTourStatus = ["not_started", "in_progress", "completed", "skipped"].includes(state?.productTourStatus) ? state.productTourStatus : "not_started";
    const step = [0, 1, 2, 3, 4].includes(state?.productTourStep) ? state.productTourStep as 0 | 1 | 2 | 3 | 4 : 0;
    const next: AuthUser = { id: authenticated.id, email: authenticated.email ?? "", name: profile.name, onboarding: { step: state?.onboardingStep ?? profile.onboardingStep, completed: state?.onboardingCompleted ?? profile.onboardingCompleted }, productTour: { status, step, dismissedTips: Array.isArray(state?.dismissedProductTips) ? state.dismissedProductTips.filter((tip: unknown): tip is string => typeof tip === "string") : [] }, theme: profile.theme === "dark" || profile.theme === "system" ? profile.theme : "light", locale: profile.locale === "id" ? "id" : "en" };
    if (current === generation.current) { setUser(next); setStatus("ready"); setError(null); }
    return next;
  }, [configured]);
  useEffect(() => {
    let active = true;
    const load = () => { void refreshUser().catch((reason) => { if (active) { setError(reason instanceof Error ? reason.message : "Could not restore your session."); setStatus("error"); } }); };
    load();
    if (!configured) return () => { active = false; };
    const client = getSupabaseBrowserClient();
    const { data: { subscription } } = client.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") { generation.current += 1; setUser(null); setStatus("ready"); setError(null); }
      else if (event !== "INITIAL_SESSION") setTimeout(() => { if (active) load(); }, 0);
    });
    const onFocus = () => { if (document.visibilityState === "visible") load(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => { active = false; generation.current += 1; subscription.unsubscribe(); window.removeEventListener("focus", onFocus); document.removeEventListener("visibilitychange", onFocus); };
  }, [configured, refreshUser]);
  const value = useMemo<AuthValue>(() => ({
    user, status, error, configured, refreshUser,
    async signIn(email, password) {
      const { error } = await getSupabaseBrowserClient().auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw new Error(error.message);
      return refreshUser();
    },
    async register(name, email, password) {
      const { data, error } = await getSupabaseBrowserClient().auth.signUp({ email: email.trim(), password, options: { data: { display_name: name.trim() } } });
      if (error) throw new Error(error.message);
      return data.session ? refreshUser() : null;
    },
    async signOut() {
      const { error } = await getSupabaseBrowserClient().auth.signOut({ scope: "local" });
      if (error) throw new Error(error.message);
      generation.current += 1; setUser(null); setStatus("ready");
    },
    async updateProfile(name, email) {
      if (!user) throw new Error("Please sign in again.");
      if (!name.trim()) throw new Error("Display name is required.");
      const client = getSupabaseBrowserClient();
      const changingEmail = email.trim() !== user.email;
      const { error: authError } = await client.auth.updateUser({ data: { display_name: name.trim() }, ...(changingEmail ? { email: email.trim() } : {}) });
      if (authError) throw new Error(authError.message);
      const { error: profileError } = await client.from("profiles").update({ display_name: name.trim() }).eq("id", user.id);
      if (profileError) throw new Error(profileError.message);
      await refreshUser();
      return changingEmail ? "Profile saved. If email confirmation is enabled, check your inbox to complete the email change." : "Profile updated.";
    },
    async updatePreferences(preferences) {
      if (!user) throw new Error("Please sign in again.");
      const { error } = await getSupabaseBrowserClient().rpc("update_fintrack_preferences", { p_theme: preferences.theme, p_locale: preferences.locale });
      if (error) throw new Error(error.message);
      await refreshUser();
    },
    async changePassword(current, next, confirmation) {
      if (next.length < 8) throw new Error("New password must be at least 8 characters.");
      if (next !== confirmation) throw new Error("Password confirmation does not match.");
      const { error } = await getSupabaseBrowserClient().auth.updateUser({ password: next, current_password: current });
      if (error) throw new Error(error.message);
    },
    async updateProductTour(status, step = 0) {
      if (!user) throw new Error("Please sign in again.");
      const { error } = await getSupabaseBrowserClient().rpc("update_fintrack_product_tour", { p_status: status, p_step: step });
      if (error) throw new Error(error.message);
      await refreshUser();
    },
    async dismissProductTip(tip) {
      if (!user) throw new Error("Please sign in again.");
      const { error } = await getSupabaseBrowserClient().rpc("dismiss_fintrack_product_tip", { p_tip: tip });
      if (error) throw new Error(error.message);
      await refreshUser();
    },
  }), [configured, error, refreshUser, status, user]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider.");
  return value;
}
