import { BOOTSTRAP_LOCALES } from "@/lib/i18n/locales";
import { detectReviewLanguage } from "@/lib/reviews/detect-language";

/**
 * Bootstrap fallback only (tests / cold paths). Prefer
 * `getReviewSiteLocales()` from `lib/reviews/site-locales.ts` (registry).
 */
export const REVIEW_SITE_LOCALES: readonly string[] = BOOTSTRAP_LOCALES.map(
  (locale) => locale.code,
);

/** Buyers write in languages the site does not have, so the original may use any of these. */
const REVIEW_ORIGINAL_LANGUAGES = ["en", "pt", "ru", "es", "fr", "it", "de", "pl", "uk", "nl"];

/** Choices for a review's original language: the usual ones plus every site locale. */
export function reviewOriginalLanguages(siteLocales: readonly string[]): string[] {
  return [...new Set([...REVIEW_ORIGINAL_LANGUAGES, ...siteLocales.map((code) => code.toLowerCase())])];
}

export function reviewLanguageLabel(code: string): string {
  return new Intl.DisplayNames("en", { type: "language" }).of(code) ?? code;
}

export type ReviewTranslationCopy = {
  locale: string;
  title: string;
  body: string;
};

export type ReviewOriginalCopy = {
  locale: string;
  title: string;
  body: string;
};

function hasText(value: string | null | undefined): boolean {
  return Boolean(value?.trim());
}

/** A locale translation is filled when it has a body, and a title if the original has one. */
export function isReviewTranslationFilled(
  copy: ReviewTranslationCopy,
  original: { title: string },
): boolean {
  return hasText(copy.body) && (hasText(copy.title) || !hasText(original.title));
}

/** The language the buyer wrote in: an admin's choice, else what the text says, else the form's. */
export function reviewLanguage(review: {
  locale: string;
  localeConfirmed: boolean;
  body: string;
}): string {
  const stored = review.locale.trim().toLowerCase();
  return review.localeConfirmed ? stored : (detectReviewLanguage(review.body) ?? stored);
}

export type ReviewLocaleView = {
  /** own: the buyer's words. missing: visitors get the original. wrong: a "translation" in another language. */
  state: "own" | "translated" | "missing" | "wrong";
  /** Language visitors really read on this locale's pages. */
  shownIn: string;
};

/** What visitors of one locale really read, for the admin. */
export function reviewLocaleView(
  review: ReviewOriginalCopy & {
    localeConfirmed: boolean;
    translations: readonly ReviewTranslationCopy[];
  },
  code: string,
): ReviewLocaleView {
  const language = reviewLanguage(review);
  const row = review.translations.find((item) => item.locale.toLowerCase() === code);
  const showsOriginal =
    code === review.locale.trim().toLowerCase()
    || !row
    || !isReviewTranslationFilled(row, review)
    || row.body.trim() === review.body.trim();
  if (showsOriginal) {
    return { state: code === language ? "own" : "missing", shownIn: language };
  }
  const shownIn = detectReviewLanguage(row.body) ?? code;
  return { state: shownIn === code ? "translated" : "wrong", shownIn };
}

/**
 * Locales (excluding the review's original locale) that still need title+body.
 * Uses the product content locale set — never invent a parallel list.
 */
export function missingReviewTranslationLocales(
  original: ReviewOriginalCopy,
  translations: readonly ReviewTranslationCopy[] | null | undefined,
  siteLocales: readonly string[] = REVIEW_SITE_LOCALES,
): string[] {
  const byLocale = new Map(
    (translations ?? []).map((row) => [row.locale.toLowerCase(), row] as const),
  );
  const originalCode = original.locale.trim().toLowerCase();
  return siteLocales
    .map((code) => code.toLowerCase())
    .filter((code) => code !== originalCode)
    .filter((code) => {
      const row = byLocale.get(code);
      return !row || !isReviewTranslationFilled(row, original);
    });
}

/** Human-readable publish gate: `Fill translations: PT, RU`. */
export function formatMissingReviewTranslationsError(missingLocales: readonly string[]): string {
  const labels = missingLocales.map((code) => code.toUpperCase());
  return `Fill translations: ${labels.join(", ")}`;
}

/** Visitor copy: prefer filled translation for locale, else original. */
export function resolveReviewPublicCopy(
  original: ReviewOriginalCopy,
  translations: readonly ReviewTranslationCopy[] | null | undefined,
  visitorLocale: string | null | undefined,
): { title: string; body: string } {
  const code = visitorLocale?.trim().toLowerCase();
  if (!code || code === original.locale.trim().toLowerCase()) {
    return { title: original.title, body: original.body };
  }
  const match = (translations ?? []).find((row) => row.locale.toLowerCase() === code);
  if (match && isReviewTranslationFilled(match, original)) {
    return { title: match.title, body: match.body };
  }
  // Partial translation: still fall back field-by-field to original.
  if (match) {
    return {
      title: hasText(match.title) ? match.title : original.title,
      body: hasText(match.body) ? match.body : original.body,
    };
  }
  return { title: original.title, body: original.body };
}
