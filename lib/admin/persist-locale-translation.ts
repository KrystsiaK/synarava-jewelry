import "server-only";

import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";

import { COLLECTION_TRANSLATABLE_LOCALE_FIELDS } from "@/lib/collections/translatable-locale-fields";
import { db } from "@/lib/db";
import {
  PAGE_CONTENT_STRING_FIELDS,
  PAGE_TRANSLATION_COLUMN_FIELDS,
} from "@/lib/pages/translatable-locale-fields";
import {
  getProductLocaleTextField,
  modelTranslatableProductLocaleFields,
  PRODUCT_CORE_TRANSLATABLE_FIELDS,
  shopifySpecKeyFromLocaleFieldKey,
  type ProductCoreTranslatableField,
} from "@/lib/products/product-locale-text-fields";
import {
  readDetailsLocaleField,
  writeDetailsLocaleField,
} from "@/lib/products/product-locale-draft-io";
import { getProductDetailsTranslation } from "@/components/admin/products/product-helpers";
import {
  mergeMetafieldTranslations,
  metafieldIdentityKey,
  metafieldTranslationsFromSnapshot,
  withMetafieldTranslations,
  type MetafieldTranslations,
} from "@/lib/shopify/product-metafields-shared";
import { resolveProductTranslationSyncStatus } from "@/lib/shopify/translations";

function contentHashFor(payload: unknown): string {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

function asNullableString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? value : null;
}

/** Build details JSON for ProductTranslation from a flat AI/Save field map. */
export function detailsJsonFromFlatLocaleFields(
  flat: Record<string, string>,
  previousDetails: unknown,
): Prisma.InputJsonValue {
  let details = getProductDetailsTranslation(previousDetails);
  for (const [key, value] of Object.entries(flat)) {
    const def = getProductLocaleTextField(key);
    if (!def || def.section !== "details") continue;
    details = writeDetailsLocaleField(details, key, value);
  }
  // Match save shape: drop empty material/lookbook slots.
  const materials = details.materials.filter((item) => item.title.trim() && item.body.trim());
  const stats = details.process.stats.filter((item) => item.value.trim() && item.label.trim());
  const lookbook = details.lookbook.filter((item) => item.label.trim());
  return {
    characteristics: details.characteristics,
    materialsEyebrow: details.materialsEyebrow,
    materialsTitle: details.materialsTitle,
    materials,
    process: {
      eyebrow: details.process.eyebrow,
      title: details.process.title,
      stats,
    },
    lookbookEyebrow: details.lookbookEyebrow,
    lookbookTitle: details.lookbookTitle,
    lookbook,
  } as Prisma.InputJsonValue;
}

/** Flat target map for one product locale (core + details + specs). */
export function flatFieldsFromProductLocale(input: {
  core: {
    title?: string | null;
    shortDescription?: string | null;
    description?: string | null;
    materialLine?: string | null;
    seoTitle?: string | null;
    seoDescription?: string | null;
  } | null;
  details: unknown;
  specOverlays: Record<string, string>;
}): Record<string, string> {
  const out: Record<string, string> = {};
  const core = input.core;
  if (core) {
    out.title = core.title ?? "";
    out.shortDescription = core.shortDescription ?? "";
    out.description = core.description ?? "";
    out.materialLine = core.materialLine ?? "";
    out.seoTitle = core.seoTitle ?? "";
    out.seoDescription = core.seoDescription ?? "";
  }
  const details = getProductDetailsTranslation(input.details);
  for (const def of modelTranslatableProductLocaleFields()) {
    if (def.section === "details") {
      out[def.key] = readDetailsLocaleField(details, def.key);
    } else if (def.section === "specs") {
      const specKey = shopifySpecKeyFromLocaleFieldKey(def.key);
      out[def.key] = specKey ? (input.specOverlays[specKey] ?? "") : "";
    }
  }
  return out;
}

export async function persistProductLocaleTranslation(input: {
  productId: string;
  locale: string;
  /** Merged flat fields (core + details + specs AI keys). */
  fields: Record<string, string>;
  previous: {
    title: string;
    shortDescription: string | null;
    description: string | null;
    materialLine: string | null;
    seoTitle: string | null;
    seoDescription: string | null;
    details: unknown;
    localizedHandle: string | null;
    syncStatus: "NOT_APPLICABLE" | "PENDING" | "SYNCED" | "FAILED" | "CONFLICT";
  } | null;
  hasShopifyLink: boolean;
  workingSnapshot: unknown;
}): Promise<void> {
  const locale = input.locale.trim().toLowerCase();
  const core: Record<ProductCoreTranslatableField, string> = {
    title: input.fields.title ?? input.previous?.title ?? "",
    shortDescription: input.fields.shortDescription ?? input.previous?.shortDescription ?? "",
    description: input.fields.description ?? input.previous?.description ?? "",
    materialLine: input.fields.materialLine ?? input.previous?.materialLine ?? "",
    seoTitle: input.fields.seoTitle ?? input.previous?.seoTitle ?? "",
    seoDescription: input.fields.seoDescription ?? input.previous?.seoDescription ?? "",
  };
  for (const key of PRODUCT_CORE_TRANSLATABLE_FIELDS) {
    if (typeof input.fields[key] === "string") core[key] = input.fields[key];
  }

  const details = detailsJsonFromFlatLocaleFields(input.fields, input.previous?.details ?? null);
  const copy = {
    localizedHandle: input.previous?.localizedHandle ?? null,
    title: core.title || "Untitled",
    shortDescription: asNullableString(core.shortDescription),
    description: asNullableString(core.description),
    materialLine: asNullableString(core.materialLine),
    seoTitle: asNullableString(core.seoTitle),
    seoDescription: asNullableString(core.seoDescription),
    details,
  };
  const hash = contentHashFor(copy);
  const syncStatus = resolveProductTranslationSyncStatus({
    hasShopifyLink: input.hasShopifyLink,
    previousSyncStatus: input.previous?.syncStatus,
    previousShared: input.previous
      ? {
          handle: "",
          title: input.previous.title,
          descriptionHtml: input.previous.description ?? "",
          seoTitle: input.previous.seoTitle ?? "",
          seoDescription: input.previous.seoDescription ?? "",
        }
      : null,
    nextShared: {
      handle: "",
      title: copy.title,
      descriptionHtml: copy.description ?? "",
      seoTitle: copy.seoTitle ?? "",
      seoDescription: copy.seoDescription ?? "",
    },
  });

  await db.productTranslation.upsert({
    where: { productId_locale: { productId: input.productId, locale } },
    create: {
      productId: input.productId,
      locale,
      ...copy,
      reviewStatus: "DRAFT",
      reviewedAt: null,
      contentHash: hash,
      syncStatus,
    },
    update: {
      ...copy,
      reviewStatus: "DRAFT",
      contentHash: hash,
      syncStatus,
      syncError: null,
    },
  });

  // Spec overlays → same extras.metafieldTranslations path as Save.
  const specPatch: MetafieldTranslations = { [locale]: {} };
  let wroteSpec = false;
  for (const [field, value] of Object.entries(input.fields)) {
    const def = getProductLocaleTextField(field);
    if (!def || def.section !== "specs") continue;
    const specKey = shopifySpecKeyFromLocaleFieldKey(field);
    if (!specKey || !value.trim()) continue;
    specPatch[locale]![metafieldIdentityKey("custom", specKey)] = value;
    wroteSpec = true;
  }
  if (!wroteSpec) return;

  const existing = metafieldTranslationsFromSnapshot(input.workingSnapshot);
  const merged = mergeMetafieldTranslations(existing, specPatch);
  const nextSnapshot = withMetafieldTranslations(input.workingSnapshot ?? {}, merged);
  await db.product.update({
    where: { id: input.productId },
    data: { extras: nextSnapshot as Prisma.InputJsonValue },
  });
}

export async function persistCollectionLocaleTranslation(input: {
  collectionId: string;
  locale: string;
  fields: Record<string, string>;
  previous: Record<string, string | null> | null;
  fallbackName: string;
}): Promise<void> {
  const locale = input.locale.trim().toLowerCase();
  const get = (key: string): string | null => {
    if (typeof input.fields[key] === "string") return asNullableString(input.fields[key]);
    return input.previous?.[key] ?? null;
  };
  const copy = {
    localizedHandle: input.previous?.localizedHandle ?? null,
    name: get("name") || input.fallbackName,
    subtitle: get("subtitle"),
    description: get("description"),
    manifesto: get("manifesto"),
    storyTitle: get("storyTitle"),
    storyBody: get("storyBody"),
    searchSummary: get("searchSummary"),
    ctaLabel: get("ctaLabel"),
    heroImageAlt: get("heroImageAlt"),
    symbolismLabel: get("symbolismLabel"),
    symbolismTitle: get("symbolismTitle"),
    symbolismBody: get("symbolismBody"),
    symbolismBody2: get("symbolismBody2"),
    seoTitle: get("seoTitle"),
    seoDescription: get("seoDescription"),
  };
  // Save path hash excludes seo today; keep full copy hash so bulk and future save converge.
  const hash = contentHashFor(copy);
  await db.collectionTranslation.upsert({
    where: { collectionId_locale: { collectionId: input.collectionId, locale } },
    create: {
      collectionId: input.collectionId,
      locale,
      ...copy,
      reviewStatus: "DRAFT",
      reviewedAt: null,
      contentHash: hash,
      syncStatus: "NOT_APPLICABLE",
    },
    update: {
      ...copy,
      reviewStatus: "DRAFT",
      contentHash: hash,
      syncStatus: "NOT_APPLICABLE",
      syncError: null,
    },
  });
}

export async function persistPageLocaleTranslation(input: {
  pageId: string;
  locale: string;
  fields: Record<string, string>;
  previousColumns: {
    title: string;
    excerpt: string | null;
    seoTitle: string | null;
    seoDescription: string | null;
    localizedHandle: string | null;
  } | null;
  previousContent: Record<string, unknown>;
  fallbackTitle: string;
  hasShopifyLink: boolean;
}): Promise<void> {
  const locale = input.locale.trim().toLowerCase();
  const columns: Record<string, string | null> = {
    title: input.fallbackTitle,
    excerpt: null,
    seoTitle: null,
    seoDescription: null,
  };
  for (const key of PAGE_TRANSLATION_COLUMN_FIELDS) {
    if (typeof input.fields[key] === "string") {
      columns[key] = key === "title"
        ? (input.fields[key].trim() || input.fallbackTitle)
        : asNullableString(input.fields[key]);
    } else if (input.previousColumns) {
      const prev = input.previousColumns[key as keyof typeof input.previousColumns];
      columns[key] = typeof prev === "string" ? prev : null;
    }
  }
  if (!columns.title) columns.title = input.fallbackTitle;

  const content: Record<string, unknown> = { ...input.previousContent };
  for (const key of PAGE_CONTENT_STRING_FIELDS) {
    if (typeof input.fields[key] === "string") {
      const value = input.fields[key].trim();
      if (value) content[key] = input.fields[key];
      else if (!(key in content)) content[key] = "";
    }
  }

  const hashPayload = {
    title: columns.title,
    localizedHandle: input.previousColumns?.localizedHandle ?? null,
    excerpt: columns.excerpt,
    seoTitle: columns.seoTitle,
    seoDescription: columns.seoDescription,
    ...content,
  };
  const hash = contentHashFor(hashPayload);
  const syncStatus = input.hasShopifyLink ? ("PENDING" as const) : ("NOT_APPLICABLE" as const);

  await db.pageTranslation.upsert({
    where: { pageId_locale: { pageId: input.pageId, locale } },
    create: {
      pageId: input.pageId,
      locale,
      title: String(columns.title),
      localizedHandle: input.previousColumns?.localizedHandle ?? null,
      excerpt: columns.excerpt,
      seoTitle: columns.seoTitle,
      seoDescription: columns.seoDescription,
      content: content as Prisma.InputJsonValue,
      contentHash: hash,
      syncStatus,
      reviewStatus: "DRAFT",
    },
    update: {
      title: String(columns.title),
      excerpt: columns.excerpt,
      seoTitle: columns.seoTitle,
      seoDescription: columns.seoDescription,
      content: content as Prisma.InputJsonValue,
      contentHash: hash,
      syncStatus,
      syncError: null,
      reviewStatus: "DRAFT",
    },
  });
}

export { COLLECTION_TRANSLATABLE_LOCALE_FIELDS };
