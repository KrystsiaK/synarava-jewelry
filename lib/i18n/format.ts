import type { Locale } from "./locales";

/**
 * Default BCP-47 tags for Intl number/date formatting when the registry
 * intlLocale is not available on the client. Not a routing allowlist —
 * StorefrontLocale.intlLocale is the source of truth when languages are added
 * in admin (es → es-ES, it → it-IT, fr → fr-FR).
 */
const DEFAULT_INTL_BY_CODE: Record<string, string> = {
  en: "en-IE",
  pt: "pt-PT",
  ru: "ru-RU",
  es: "es-ES",
  it: "it-IT",
  fr: "fr-FR",
  de: "de-DE",
  pl: "pl-PL",
};

export function localeTag(locale: Locale) {
  return DEFAULT_INTL_BY_CODE[locale] ?? locale;
}

export function formatCurrency(
  amount: number,
  currency: string,
  locale: Locale,
) {
  return new Intl.NumberFormat(localeTag(locale), {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
  }).format(amount);
}

// Shopify Storefront API LanguageCode enum values for @inContext(language:).
// Prefer registry shopifyLocale when wiring new languages; these defaults cover
// bootstrap + Romance launch codes used before a registry round-trip.
const SHOPIFY_STOREFRONT_LANGUAGE_CODES: Record<string, string> = {
  en: "EN",
  pt: "PT_PT",
  ru: "RU",
  es: "ES",
  it: "IT",
  fr: "FR",
  de: "DE",
  pl: "PL",
};

export function shopifyLanguage(locale: Locale) {
  return SHOPIFY_STOREFRONT_LANGUAGE_CODES[locale] ?? locale.toUpperCase().replace("-", "_");
}
