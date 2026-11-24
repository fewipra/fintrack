"use client";

import { createBrowserClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { getSupabaseConfig, SESSION_MAX_AGE } from "@/lib/supabase/config";

export function getSupabaseBrowserClient() {
  const { url, key, configured } = getSupabaseConfig();
  if (!configured) throw new Error("Supabase is not configured. Add the Project URL and publishable key to .env.local.");
  return createBrowserClient(url, key, {
    cookieOptions: { path: "/", sameSite: "lax", maxAge: SESSION_MAX_AGE, secure: window.location.protocol === "https:" },
    cookies: {
      getAll: () => parseCookieHeader(document.cookie),
      setAll(values) {
        // SSR applies its own persistence age after cookieOptions. Clamp at the
        // actual write, while keeping deletion cookies immediately expired.
        values.forEach(({ name, value, options }) => {
          document.cookie = serializeCookieHeader(name, value, { ...options, maxAge: options.maxAge === 0 ? 0 : SESSION_MAX_AGE });
        });
      },
    },
  });
}
