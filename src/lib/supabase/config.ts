export const SESSION_MAX_AGE = 30 * 24 * 60 * 60;

export function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  let validKey = key.startsWith("sb_publishable_");
  if (key.startsWith("eyJ")) {
    try { validKey = JSON.parse(atob(key.split(".")[1])).role === "anon"; } catch { validKey = false; }
  }
  return { url, key, configured: /^https?:\/\//.test(url) && validKey };
}
