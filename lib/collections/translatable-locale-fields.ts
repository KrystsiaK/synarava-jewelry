/**
 * Collection locale fields written by Save (and bulk translate-missing).
 * Keep in sync with `readCollectionTranslationFields` / translation upsert copy
 * in `app/admin/actions/collections.ts`. Derived from the localized registry
 * minus handle + section rows that live on CollectionSection, not Translation.
 */
import {
  COLLECTION_FIELD_REGISTRY,
  localizedFields,
} from "@/lib/i18n/admin-field-registry";

/**
 * Columns written by `saveCollectionAction` translation upsert.
 * SEO stays on the EN Collection base row today — not on CollectionTranslation.
 */
const COLLECTION_TRANSLATION_COLUMNS = new Set([
  "name",
  "subtitle",
  "description",
  "manifesto",
  "storyTitle",
  "storyBody",
  "symbolismLabel",
  "symbolismTitle",
  "symbolismBody",
  "symbolismBody2",
  "searchSummary",
  "ctaLabel",
  "heroImageAlt",
]);

/** Flat string keys bulk/save may translate (never localizedHandle). */
export const COLLECTION_TRANSLATABLE_LOCALE_FIELDS: readonly string[] = Object.freeze(
  localizedFields(COLLECTION_FIELD_REGISTRY)
    .map((field) => field.key)
    .filter((key) => key !== "localizedHandle" && COLLECTION_TRANSLATION_COLUMNS.has(key)),
);
