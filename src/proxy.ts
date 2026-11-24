import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig, SESSION_MAX_AGE } from "@/lib/supabase/config";

export async function proxy(request: NextRequest) {
  const { url, key, configured } = getSupabaseConfig();
  let response = NextResponse.next({ request });
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  if (!configured) return response;
  const client = createServerClient(url, key, {
    cookieOptions: { path: "/", sameSite: "lax", maxAge: SESSION_MAX_AGE, secure: request.nextUrl.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https" },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values) {
        values.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        response.headers.set("Cache-Control", "private, no-store, max-age=0");
        values.forEach(({ name, value, options }) => response.cookies.set(name, value, { ...options, maxAge: options.maxAge === 0 ? 0 : SESSION_MAX_AGE }));
      },
    },
  });
  // The protected server layout and every database function independently validate access.
  await client.auth.getClaims().catch(() => undefined);
  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"] };
