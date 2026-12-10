import "server-only";

import { getStorefrontLocales } from "@/lib/i18n/storefront-locale-cache";
import { REVIEW_SITE_LOCALES } from "@/lib/reviews/translations";

/** Non-deleted StorefrontLocale codes for review translation gates. */
export async function getReviewSiteLocales(): Promise<string[]> {
  const locales = await getStorefrontLocales();
  const codes = locales
    .filter((locale) => !locale.deletedAt)
    .map((locale) => locale.code.trim().toLowerCase())
    .filter(Boolean);
  return codes.length > 0 ? codes : [...REVIEW_SITE_LOCALES];
}
