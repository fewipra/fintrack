import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { getSupabaseConfig, SESSION_MAX_AGE } from "@/lib/supabase/config";

export async function getSupabaseServerClient() {
  const { url, key } = getSupabaseConfig();
  const cookieStore = await cookies();
  const requestHeaders = await headers();
  return createServerClient(url, key, {
    cookieOptions: { path: "/", sameSite: "lax", maxAge: SESSION_MAX_AGE, secure: requestHeaders.get("x-forwarded-proto") === "https" },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(values) {
        try { values.forEach(({ name, value, options }) => cookieStore.set(name, value, { ...options, maxAge: options.maxAge === 0 ? 0 : SESSION_MAX_AGE })); }
        catch { /* Server Components are read-only; Proxy refreshes response cookies. */ }
      },
    },
  });
}

export async function getServerSession() {
  if (!getSupabaseConfig().configured) return { kind: "unconfigured" as const };
  // Auth verifies time-sensitive tokens. Run it for a real request, including
  // navigations where Next can otherwise prerender with prefetched cookies.
  await connection();
  try {
    const client = await getSupabaseServerClient();
    const { data: { user }, error } = await client.auth.getUser();
    if (!user) {
      if (error && error.name !== "AuthSessionMissingError" && ![400,401,403].includes(error.status ?? 0)) return { kind: "error" as const, message: "We could not reach authentication. Please try again." };
      return { kind: "signed-out" as const };
    }
    const { data: session, error: sessionError } = await client.rpc("get_session_status");
    if (sessionError) return { kind: "error" as const, message: "Could not validate your workspace session. Check the Supabase migration and connection." };
    if (!session?.valid) return { kind: "signed-out" as const };
    const { data: profile, error: profileError } = await client.from("profiles").select("onboarding_completed_at").eq("id", user.id).maybeSingle();
    if (profileError) return { kind: "error" as const, message: "Could not load your profile. Please try again." };
    return { kind: "authenticated" as const, completed: Boolean(profile?.onboarding_completed_at) };
  } catch {
    return { kind: "error" as const, message: "Supabase is currently unavailable. Please try again." };
  }
}
