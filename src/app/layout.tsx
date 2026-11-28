import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { cookies, headers } from "next/headers";

import { AppProviders } from "@/app/providers";
import { parsePreferencesCookie } from "@/lib/preferences-data";
import "./globals.css";

const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "FinTrack — Personal finance, made clear", template: "%s | FinTrack" },
  description: "A personal finance tracker for transactions, accounts, debt, and insights.",
};

// Extend the document into iPhone safe areas. Individual mobile shells use
// safe-area inset variables for their content and fixed controls.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// The initial theme and language come from a request cookie. In Next 16's
// Cache Components model, this layout must explicitly opt into blocking data.
export const instant = false;

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [cookieStore, requestHeaders] = await Promise.all([cookies(), headers()]);
  const preferences = parsePreferencesCookie(cookieStore.get("fintrack-ui")?.value);
  const nativeIos = requestHeaders.get("user-agent")?.includes("FinTrack-iOS") ?? false;
  return <html lang={preferences.locale} data-native-ios={nativeIos ? "true" : undefined} className={`${geist.variable}${preferences.theme === "dark" ? " dark" : ""}`}><body><AppProviders initialPreferences={preferences}>{children}</AppProviders></body></html>;
}
