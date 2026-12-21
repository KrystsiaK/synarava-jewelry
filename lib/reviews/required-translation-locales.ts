import "server-only";

import { getPublishedStorefrontLocales } from "@/lib/i18n/storefront-locale-cache";
import { REVIEW_SITE_LOCALES } from "@/lib/reviews/translations";

/**
 * Locales that must be filled before a review can be published.
 * Source of truth: Published storefront locales only (ADR-0007).
 * Draft / Retired never block publish — editors may still prepare them.
 */
export async function getRequiredReviewTranslationLocales(): Promise<string[]> {
  const locales = await getPublishedStorefrontLocales();
  const codes = locales
    .map((locale) => locale.code.trim().toLowerCase())
    .filter(Boolean);
  // Emergency bootstrap only when the registry is empty / unreachable.
  return codes.length > 0 ? codes : [...REVIEW_SITE_LOCALES];
}
