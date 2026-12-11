import "server-only";

import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";

import { getProductDetailsTranslation } from "@/components/admin/products/product-helpers";
import { normalizeRichTextFields, normalizeRichTextForStorage } from "@/lib/content/rich-text";
import { db } from "@/lib/db";
import {
  readDetailsLocaleField,
  writeDetailsLocaleField,
} from "@/lib/products/product-locale-draft-io";
import {
  getProductLocaleTextField,
  modelTranslatableProductLocaleFields,
  PRODUCT_CORE_TRANSLATABLE_FIELDS,
  shopifySpecKeyFromLocaleFieldKey,
} from "@/lib/products/product-locale-text-fields";
import {
  mergeMetafieldTranslations,
  metafieldIdentityKey,
  metafieldTranslationsFromSnapshot,
  withMetafieldTranslations,
  type MetafieldTranslations,
} from "@/lib/shopify/product-metafields-shared";
import { resolveProductTranslationSyncStatus } from "@/lib/shopify/translations";
import { slugify } from "@/lib/text/slug";

function hashPayload(payload: unknown): string {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

export type ProductLocaleTranslationFieldInput = {
  title: string;
  shortDescription: string;
  description: string;
  materialLine: string;
  seoTitle: string;
  seoDescription: string;
  reviewedFlag?: string;
};

type ProductPrevious = {
  title: string;
  description: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  syncStatus: "NOT_APPLICABLE" | "PENDING" | "SYNCED" | "FAILED" | "CONFLICT";
  localizedHandle: string | null;
};

export function detailsJsonFromFlatLocaleFields(
  flat: Record<string, string>,
  previousDetails: unknown,
): Prisma.InputJsonValue {
  let details = getProductDetailsTranslation(previousDetails);
  for (const [key, value] of Object.entries(flat)) {
    const def = getProductLocaleTextField(key);
    if (!def || def.section !== "details") continue;
    details = writeDetailsLocaleField(
      details,
      key,
      key.startsWith("materialBody") ? normalizeRichTextForStorage(value) : value,
    );
  }
  return {
    characteristics: details.characteristics,
    materialsEyebrow: details.materialsEyebrow,
    materialsTitle: details.materialsTitle,
    materials: details.materials.filter((item) => item.title.trim() && item.body.trim()),
    process: {
      eyebrow: details.process.eyebrow,
      title: details.process.title,
      stats: details.process.stats.filter((item) => item.value.trim() && item.label.trim()),
    },
    lookbookEyebrow: details.lookbookEyebrow,
    lookbookTitle: details.lookbookTitle,
    lookbook: details.lookbook.filter((item) => item.label.trim()),
  } as Prisma.InputJsonValue;
}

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
  if (input.core) {
    out.title = input.core.title ?? "";
    out.shortDescription = input.core.shortDescription ?? "";
    out.description = input.core.description ?? "";
    out.materialLine = input.core.materialLine ?? "";
    out.seoTitle = input.core.seoTitle ?? "";
    out.seoDescription = input.core.seoDescription ?? "";
  }
  const details = getProductDetailsTranslation(input.details);
  for (const def of modelTranslatableProductLocaleFields()) {
    if (def.section === "details") out[def.key] = readDetailsLocaleField(details, def.key);
    else if (def.section === "specs") {
      const specKey = shopifySpecKeyFromLocaleFieldKey(def.key);
      out[def.key] = specKey ? (input.specOverlays[specKey] ?? "") : "";
    }
  }
  for (const key of PRODUCT_CORE_TRANSLATABLE_FIELDS) {
    if (!(key in out)) out[key] = "";
  }
  return out;
}

export function buildProductLocaleTranslationRow(input: {
  fields: ProductLocaleTranslationFieldInput;
  details: unknown;
  previous: ProductPrevious | null;
  hasShopifyLink: boolean;
  sourceTranslationChanged: boolean;
}) {
  const rich = normalizeRichTextFields(
    {
      shortDescription: input.fields.shortDescription,
      description: input.fields.description,
      seoDescription: input.fields.seoDescription,
    },
    ["shortDescription", "description", "seoDescription"],
  );
  const copy = {
    localizedHandle: null as string | null,
    title: input.fields.title,
    shortDescription: rich.shortDescription || null,
    description: rich.description || null,
    materialLine: input.fields.materialLine || null,
    seoTitle: input.fields.seoTitle || null,
    seoDescription: rich.seoDescription || null,
    details: input.details as Prisma.InputJsonValue,
  };
  const reviewed = input.fields.reviewedFlag === "on"
    && Boolean(input.fields.title && input.fields.shortDescription && input.fields.description);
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
    sourceTranslationChanged: input.sourceTranslationChanged,
  });
  return {
    copy,
    contentHash: hashPayload(copy),
    reviewed,
    syncStatus,
    previousHandle: input.previous?.localizedHandle ?? null,
  };
}

export async function upsertProductLocaleTranslation(input: {
  productId: string;
  locale: string;
  fields: ProductLocaleTranslationFieldInput;
  details: unknown;
  previous: ProductPrevious | null;
  hasShopifyLink: boolean;
  sourceTranslationChanged: boolean;
  specFieldValues?: Record<string, string>;
  workingSnapshot?: unknown;
}) {
  const row = buildProductLocaleTranslationRow(input);
  const { copy, reviewed, syncStatus, contentHash } = row;
  await db.productTranslation.upsert({
    where: { productId_locale: { productId: input.productId, locale: input.locale } },
    update: {
      ...copy,
      reviewStatus: reviewed ? "REVIEWED" : "DRAFT",
      reviewedAt: reviewed ? new Date() : null,
      contentHash,
      syncStatus,
      syncError: null,
    },
    create: {
      productId: input.productId,
      locale: input.locale,
      ...copy,
      reviewStatus: reviewed ? "REVIEWED" : "DRAFT",
      reviewedAt: reviewed ? new Date() : null,
      contentHash,
      syncStatus,
    },
  });
  if (!input.specFieldValues) return row;
  const specPatch: MetafieldTranslations = { [input.locale]: {} };
  let wroteSpec = false;
  for (const [field, value] of Object.entries(input.specFieldValues)) {
    const def = getProductLocaleTextField(field);
    if (!def || def.section !== "specs") continue;
    const specKey = shopifySpecKeyFromLocaleFieldKey(field);
    if (!specKey || !value.trim()) continue;
    specPatch[input.locale]![metafieldIdentityKey("custom", specKey)] = value;
    wroteSpec = true;
  }
  if (wroteSpec) {
    await db.product.update({
      where: { id: input.productId },
      data: {
        extras: withMetafieldTranslations(
          input.workingSnapshot ?? {},
          mergeMetafieldTranslations(
            metafieldTranslationsFromSnapshot(input.workingSnapshot),
            specPatch,
          ),
        ) as Prisma.InputJsonValue,
      },
    });
  }
  return row;
}

export type CollectionLocaleTranslationFieldInput = {
  name: string;
  subtitle: string;
  description: string;
  manifesto: string;
  storyTitle: string;
  storyBody: string;
  searchSummary: string;
  ctaLabel: string;
  heroImageAlt: string;
  symbolismLabel: string;
  symbolismTitle: string;
  symbolismBody: string;
  symbolismBody2: string;
  localizedHandle: string;
  reviewedFlag?: string;
};

const COLLECTION_KEYS = [
  "name", "subtitle", "description", "manifesto", "storyTitle", "storyBody",
  "searchSummary", "ctaLabel", "heroImageAlt", "symbolismLabel", "symbolismTitle",
  "symbolismBody", "symbolismBody2",
] as const;

export function collectionFieldsFromMaps(input: {
  merged: Record<string, string>;
  previous: Record<string, unknown> | null;
  localizedHandle: string;
}): CollectionLocaleTranslationFieldInput {
  const get = (key: string): string => {
    if (typeof input.merged[key] === "string") return input.merged[key];
    const prev = input.previous?.[key];
    return typeof prev === "string" ? prev : "";
  };
  return {
    ...Object.fromEntries(COLLECTION_KEYS.map((key) => [key, get(key)])),
    localizedHandle: input.localizedHandle,
  } as CollectionLocaleTranslationFieldInput;
}

export function buildCollectionLocaleTranslationRow(input: {
  fields: CollectionLocaleTranslationFieldInput;
  fallbackName: string;
}) {
  const rich = normalizeRichTextFields(
    {
      description: input.fields.description,
      manifesto: input.fields.manifesto,
      storyBody: input.fields.storyBody,
      searchSummary: input.fields.searchSummary,
      symbolismBody: input.fields.symbolismBody,
      symbolismBody2: input.fields.symbolismBody2,
    },
    ["description", "manifesto", "storyBody", "searchSummary", "symbolismBody", "symbolismBody2"],
  );
  const copy = {
    localizedHandle: slugify(input.fields.localizedHandle) || null,
    name: input.fields.name || input.fallbackName,
    subtitle: input.fields.subtitle || null,
    description: rich.description || null,
    manifesto: rich.manifesto || null,
    storyTitle: input.fields.storyTitle || null,
    storyBody: rich.storyBody || null,
    searchSummary: rich.searchSummary || null,
    ctaLabel: input.fields.ctaLabel || null,
    heroImageAlt: input.fields.heroImageAlt || null,
    symbolismLabel: input.fields.symbolismLabel || null,
    symbolismTitle: input.fields.symbolismTitle || null,
    symbolismBody: rich.symbolismBody || null,
    symbolismBody2: rich.symbolismBody2 || null,
  };
  const reviewed = input.fields.reviewedFlag === "on" && Boolean(input.fields.name);
  return {
    copy,
    contentHash: hashPayload(copy),
    reviewed,
    syncStatus: reviewed ? ("PENDING" as const) : ("NOT_APPLICABLE" as const),
  };
}

export async function upsertCollectionLocaleTranslation(input: {
  collectionId: string;
  locale: string;
  fields: CollectionLocaleTranslationFieldInput;
  fallbackName: string;
}) {
  const row = buildCollectionLocaleTranslationRow(input);
  const { copy, reviewed, syncStatus, contentHash } = row;
  await db.collectionTranslation.upsert({
    where: { collectionId_locale: { collectionId: input.collectionId, locale: input.locale } },
    update: {
      ...copy,
      reviewStatus: reviewed ? "REVIEWED" : "DRAFT",
      reviewedAt: reviewed ? new Date() : null,
      contentHash,
      syncStatus,
    },
    create: {
      collectionId: input.collectionId,
      locale: input.locale,
      ...copy,
      reviewStatus: reviewed ? "REVIEWED" : "DRAFT",
      reviewedAt: reviewed ? new Date() : null,
      contentHash,
      syncStatus,
    },
  });
  return row;
}

export type PageLocaleTranslationFieldInput = {
  title: string;
  excerpt: string;
  seoTitle: string;
  seoDescription: string;
};

export function buildPageLocaleTranslationRow(input: {
  fields: PageLocaleTranslationFieldInput;
  localizedHandle: string | null;
  content: Prisma.InputJsonValue;
  fallbackTitle: string;
  hasShopifyLink: boolean;
}) {
  const contentObject =
    input.content && typeof input.content === "object" && !Array.isArray(input.content)
      ? (input.content as Record<string, unknown>)
      : {};
  return {
    title: input.fields.title || input.fallbackTitle,
    localizedHandle: input.localizedHandle,
    excerpt: input.fields.excerpt || null,
    seoTitle: input.fields.seoTitle || null,
    seoDescription: input.fields.seoDescription || null,
    content: input.content,
    contentHash: hashPayload({
      title: input.fields.title,
      localizedHandle: input.localizedHandle,
      excerpt: input.fields.excerpt,
      seoTitle: input.fields.seoTitle,
      seoDescription: input.fields.seoDescription,
      ...contentObject,
    }),
    syncStatus: input.hasShopifyLink ? ("PENDING" as const) : ("NOT_APPLICABLE" as const),
  };
}

export async function upsertPageLocaleTranslation(input: {
  pageId: string;
  locale: string;
  fields: PageLocaleTranslationFieldInput;
  localizedHandle: string | null;
  content: Prisma.InputJsonValue;
  fallbackTitle: string;
  hasShopifyLink: boolean;
}) {
  const row = buildPageLocaleTranslationRow(input);
  await db.pageTranslation.upsert({
    where: { pageId_locale: { pageId: input.pageId, locale: input.locale } },
    update: {
      title: row.title,
      localizedHandle: row.localizedHandle,
      excerpt: row.excerpt,
      seoTitle: row.seoTitle,
      seoDescription: row.seoDescription,
      content: row.content,
      contentHash: row.contentHash,
      syncStatus: row.syncStatus,
    },
    create: {
      pageId: input.pageId,
      locale: input.locale,
      title: row.title,
      localizedHandle: row.localizedHandle,
      excerpt: row.excerpt,
      seoTitle: row.seoTitle,
      seoDescription: row.seoDescription,
      content: row.content,
      contentHash: row.contentHash,
      syncStatus: row.syncStatus,
    },
  });
  return row;
}
