import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { cookies } from "next/headers";

import { AppProviders } from "@/app/providers";
import { parsePreferencesCookie } from "@/lib/preferences-data";
import "./globals.css";

const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "FinTrack — Personal finance, made clear", template: "%s | FinTrack" },
  description: "A personal finance tracker for transactions, accounts, debt, and insights.",
};

// The initial theme and language come from a request cookie. In Next 16's
// Cache Components model, this layout must explicitly opt into blocking data.
export const instant = false;

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const preferences = parsePreferencesCookie((await cookies()).get("fintrack-ui")?.value);
  return <html lang={preferences.locale} className={`${geist.variable}${preferences.theme === "dark" ? " dark" : ""}`}><body><AppProviders initialPreferences={preferences}>{children}</AppProviders></body></html>;
}
