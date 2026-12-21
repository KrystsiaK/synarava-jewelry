/**
 * Page locale fields written by Save (and bulk translate-missing).
 * Column keys live on PageTranslation; content keys live in PageTranslation.content
 * (same shape as `readPageTranslationFields` / save upsert in pages.ts).
 */
import { SHOP_PAGE_COPY_KEYS } from "@/lib/content/shop-page-copy";

/** Top-level PageTranslation columns (excluding localizedHandle). */
export const PAGE_TRANSLATION_COLUMN_FIELDS = [
  "title",
  "excerpt",
  "seoTitle",
  "seoDescription",
] as const;

/**
 * String keys stored under PageTranslation.content (and Page.content for EN).
 * Includes primary `body`. Skips nested legal/service/material lexicon structures
 * and href-only keys that are not prose for bulk AI.
 */
export const PAGE_CONTENT_STRING_FIELDS = [
  "eyebrow",
  "body",
  "ctaLabel",
  "heroImageAlt",
  "calloutEyebrow",
  "calloutHeading",
  "heroOpeningLabel",
  "heroCountLabel",
  "heroQualifier",
  "detailShopLabel",
  "detailCollectionsLabel",
  "detailScrollLabel",
  "detailManifestoEyebrow",
  "detailManifestoGhost",
  "detailStoryEyebrow",
  "detailAccentCodeLabel",
  "detailTeaserEyebrow",
  "detailTeaserHeading",
  "detailTeaserShopLabel",
  "detailCatalogEyebrow",
  "detailCatalogHeading",
  "quote",
  "secondaryTitle",
  "secondaryBody",
  "archiveSectionLabel",
  "editSectionEyebrow",
  "editSectionTitle",
  "editSectionBody",
  "editSectionViewAllLabel",
  "materialSectionEyebrow",
  "materialSectionTitle",
  "materialSectionNoteLabel",
  "manifestoSectionLabel",
  "manifestoSectionAttribution",
  "finalCtaLabel",
  "finalSecondaryCtaLabel",
  "finalFooterTitle",
  "finalContactLabel",
  "legalIntro",
  "legalLastUpdatedLabel",
  ...SHOP_PAGE_COPY_KEYS,
] as const;

/** All flat string keys bulk may translate for a page locale. */
export const PAGE_TRANSLATABLE_LOCALE_FIELDS: readonly string[] = Object.freeze([
  ...PAGE_TRANSLATION_COLUMN_FIELDS,
  ...PAGE_CONTENT_STRING_FIELDS,
]);
