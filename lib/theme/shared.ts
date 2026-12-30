export const THEME_COOKIE_NAME = "synarava-theme";

export const THEME_OPTIONS = ["light", "dark", "system"] as const;

export type ThemePreference = (typeof THEME_OPTIONS)[number];

/** What a visitor sees until they pick a theme themselves. */
export const DEFAULT_THEME_PREFERENCE: ThemePreference = "light";

/** Browser address bar colour; matches the page background of each theme. */
export const THEME_COLORS = { light: "#f5f6f8", dark: "#0d0d0d" } as const;

export function isThemePreference(value: string | undefined | null): value is ThemePreference {
  return value === "light" || value === "dark" || value === "system";
}

export function readThemePreference(cookieValue: string | undefined | null): ThemePreference {
  return isThemePreference(cookieValue) ? cookieValue : DEFAULT_THEME_PREFERENCE;
}

export function getThemeColors(preference: ThemePreference): Array<{ color: string; media?: string }> {
  return preference === "system"
    ? [
        { media: "(prefers-color-scheme: light)", color: THEME_COLORS.light },
        { media: "(prefers-color-scheme: dark)", color: THEME_COLORS.dark },
      ]
    : [{ color: THEME_COLORS[preference] }];
}
