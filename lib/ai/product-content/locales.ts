import type { StorefrontLocaleRecord } from "@/lib/i18n/storefront-locale-registry";

/** Registry language code accepted by AI generate / Apply (any non-deleted locale). */
export type AiLocale = string;

export function adminLocalesFromRegistry(
  locales: ReadonlyArray<Pick<StorefrontLocaleRecord, "code" | "deletedAt">>,
): string[] {
  const codes: string[] = [];
  for (const locale of locales) {
    if (locale.deletedAt) continue;
    const code = locale.code.trim().toLowerCase();
    if (!code || codes.includes(code)) continue;
    codes.push(code);
  }
  if (!codes.includes("en")) codes.unshift("en");
  return codes;
}

export function isRegisteredAiLocale(
  locale: string,
  registeredCodes: readonly string[],
): boolean {
  const code = locale.trim().toLowerCase();
  return code.length > 0 && registeredCodes.includes(code);
}

export function normalizeRequestedAiLocales(
  requested: readonly string[],
  registeredCodes: readonly string[],
): string[] {
  const unique: string[] = [];
  for (const locale of requested) {
    const code = locale.trim().toLowerCase();
    if (!isRegisteredAiLocale(code, registeredCodes)) continue;
    if (!unique.includes(code)) unique.push(code);
  }
  return unique;
}
