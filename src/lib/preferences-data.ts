export type ThemePreference = "light" | "dark" | "system";
export type AppLocale = "en" | "id";
export type UserPreferences = { theme: ThemePreference; locale: AppLocale };

export const defaultPreferences: UserPreferences = { theme: "light", locale: "en" };

/** Safe for both server layouts and client components. */
export function parsePreferencesCookie(value?: string): UserPreferences {
  try {
    const parsed = JSON.parse(value ? decodeURIComponent(value) : "") as Partial<UserPreferences>;
    return { theme: parsed.theme === "dark" || parsed.theme === "system" ? parsed.theme : "light", locale: parsed.locale === "id" ? "id" : "en" };
  } catch { return defaultPreferences; }
}
