import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.fewipra.fintrack",
  appName: "FinTrack",
  webDir: "capacitor-web",
  server: {
    // The iOS container always opens the deployed HTTPS application. This keeps
    // the TestFlight build aligned with the current Vercel release.
    url: "https://www.financialtracker.xyz",
    allowNavigation: ["www.financialtracker.xyz", "financialtracker.xyz", "bywkfvxmlpjdfozdzfqe.supabase.co"],
  },
  ios: {
    // Let the web app own the notch and home-indicator spacing via
    // `env(safe-area-inset-*)`. Automatic UIKit insets were leaving the
    // WebView's system background visible at the scroll boundaries.
    contentInset: "never",
    // Avoid iOS resolving the uncovered WebView surface to system black.
    backgroundColor: "#f7faf8",
    // Lets the server-rendered shell identify the native iOS container before
    // the page hydrates, without changing regular Safari/desktop layout.
    appendUserAgent: " FinTrack-iOS",
    preferredContentMode: "mobile",
  },
};

export default config;
