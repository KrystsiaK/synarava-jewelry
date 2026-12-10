import "server-only";

import { getStorefrontLocales } from "@/lib/i18n/storefront-locale-cache";
import { REVIEW_SITE_LOCALES } from "@/lib/reviews/translations";

/**
 * Non-deleted StorefrontLocale codes — admin may prepare / AI-translate Draft
 * locales. Publish gates must use `getRequiredReviewTranslationLocales` instead
 * (Published only).
 */
export async function getReviewSiteLocales(): Promise<string[]> {
  const locales = await getStorefrontLocales();
  const codes = locales
    .filter((locale) => !locale.deletedAt)
    .map((locale) => locale.code.trim().toLowerCase())
    .filter(Boolean);
  return codes.length > 0 ? codes : [...REVIEW_SITE_LOCALES];
}
