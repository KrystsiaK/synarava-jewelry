"use client";
/* eslint-disable no-restricted-syntax -- legacy admin form still uses raw/hidden inputs; migrate to synarava-cms in a dedicated PR */

import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";

import {
  AdminRichTextField,
  AdminSectionCard,
  AdminTextField,
} from "@/components/synarava-cms";
import { SOURCE_LOCALE } from "@/components/admin/products/product-editor-scope";
import {
  SHOPIFY_PRODUCT_SPEC_FIELDS,
  shopifyProductSpecKeysMissingInShopify,
  shopifyProductSpecOverlaysFromTranslations,
  shopifyProductSpecValuesFromWindows,
} from "@/lib/products/shopify-product-specs";
import {
  customMetafieldTypeFieldName,
  customMetafieldValueFieldName,
  metafieldTranslationsFromSnapshot,
} from "@/lib/shopify/product-metafields-shared";

const MISSING_SHOPIFY_METAFIELD_WARNING =
  "Not in Shopify yet. Save English and Push first.";

function HiddenSpecOverlayFields({
  overlaysByLocale,
}: {
  overlaysByLocale: Record<string, Record<string, string>>;
}) {
  return (
    <div hidden data-component="HiddenShopifyProductSpecOverlays">
      {Object.entries(overlaysByLocale).flatMap(([locale, overlay]) => {
        if (locale === SOURCE_LOCALE) return [];
        return SHOPIFY_PRODUCT_SPEC_FIELDS.map((spec) => {
          const name = customMetafieldValueFieldName("custom", spec.key, locale);
          return (
            <input
              key={name}
              type="hidden"
              name={name}
              value={overlay[spec.key] ?? ""}
              readOnly
            />
          );
        });
      })}
    </div>
  );
}

/**
 * Editable Shopify-owned jewelry specs on Product (Shopify group).
 * FormData names match Metafields Save → workingSnapshot.metafields → Push.
 */
export function ShopifyProductSpecsFields({
  workingSnapshot,
  shopifySnapshot,
  activeLocale = SOURCE_LOCALE,
  translationLocales = [],
  /** Optional EN overrides (e.g. after AI Apply). Merged over snapshot values. */
  enValueOverrides,
  /** Optional PT/RU overlays (e.g. after AI Apply). Merged over snapshot translations. */
  overlayOverrides,
}: {
  workingSnapshot?: unknown;
  shopifySnapshot?: unknown;
  activeLocale?: string;
  translationLocales?: Array<{ code: string }>;
  enValueOverrides?: Record<string, string>;
  overlayOverrides?: Record<string, Record<string, string>>;
}) {
  const snapshotEn = shopifyProductSpecValuesFromWindows(workingSnapshot, shopifySnapshot);
  const enValues = { ...snapshotEn, ...(enValueOverrides ?? {}) };
  const missingInShopify = new Set(shopifyProductSpecKeysMissingInShopify(shopifySnapshot));
  const allTranslations = metafieldTranslationsFromSnapshot(workingSnapshot ?? shopifySnapshot);
  const [overlaysByLocale, setOverlaysByLocale] = useState<Record<string, Record<string, string>>>(() => {
    const initial: Record<string, Record<string, string>> = {};
    for (const { code } of translationLocales) {
      if (code === SOURCE_LOCALE) continue;
      initial[code] = {
        ...shopifyProductSpecOverlaysFromTranslations(allTranslations, code),
        ...(overlayOverrides?.[code] ?? {}),
      };
    }
    return initial;
  });

  const isEn = activeLocale === SOURCE_LOCALE;
  const overlay = overlaysByLocale[activeLocale] ?? {};
  const missingCount = missingInShopify.size;

  function updateOverlay(key: string, value: string) {
    if (isEn) return;
    setOverlaysByLocale((prev) => ({
      ...prev,
      [activeLocale]: { ...(prev[activeLocale] ?? {}), [key]: value },
    }));
  }

  // Ensure translation buckets exist for every registered locale so hidden mirrors submit.
  const overlaysForSubmit: Record<string, Record<string, string>> = { ...overlaysByLocale };
  for (const { code } of translationLocales) {
    if (code === SOURCE_LOCALE) continue;
    overlaysForSubmit[code] = overlaysForSubmit[code] ?? {};
  }

  return (
    <AdminSectionCard
      data-component="ShopifyProductSpecsFields"
      icon={SlidersHorizontal}
      title="Product specs"
      owner={isEn ? "Shopify · English values" : `Shopify · ${activeLocale.toUpperCase()}, blank shows English`}
      help="Shopify-owned jewelry facts (custom.*). Save keeps them here; Push updates Shopify. Compliance and chain lengths live under Passport."
    >
        {!isEn && missingCount > 0 ? (
          <p
            className="text-xs leading-5 text-[var(--adm-warning)]"
            role="status"
            data-testid="shopify-specs-missing-metafields"
          >
            {missingCount} spec{missingCount === 1 ? "" : "s"} missing in Shopify (no Metafield
            GID). Save English values and Push first — PT/RU Markets translations cannot register
            without the metafield on the product.
          </p>
        ) : null}

      <HiddenSpecOverlayFields overlaysByLocale={overlaysForSubmit} />

      <div className="adm-pe-fields adm-pe-fields--three">
        {SHOPIFY_PRODUCT_SPEC_FIELDS.map((spec) => {
          const enName = customMetafieldValueFieldName("custom", spec.key);
          const typeName = customMetafieldTypeFieldName("custom", spec.key);
          const enValue = enValues[spec.key] ?? "";
          const overlayValue = overlay[spec.key] ?? "";
          const missing = missingInShopify.has(spec.key);
          const localeWarning = !isEn && missing ? MISSING_SHOPIFY_METAFIELD_WARNING : undefined;

          return (
            <div
              key={spec.key}
              className={spec.multiline ? "adm-pe-wide" : undefined}
              data-missing-shopify-metafield={missing ? "true" : "false"}
            >
              <input type="hidden" name={typeName} value={spec.type} readOnly />
              <div hidden={!isEn} aria-hidden={!isEn || undefined}>
                {spec.multiline ? (
                  <AdminRichTextField
                    label={spec.label}
                    owner="Shopify"
                    name={enName}
                    defaultValue={enValue}
                    placeholder="Not set"
                    help={`custom.${spec.key}`}
                  />
                ) : (
                  <AdminTextField
                    label={spec.label}
                    owner="Shopify"
                    name={enName}
                    defaultValue={enValue}
                    placeholder="Not set"
                    help={`custom.${spec.key}`}
                  />
                )}
              </div>
              {!isEn ? (
                spec.multiline ? (
                  <AdminRichTextField
                    label={spec.label}
                    owner="Shopify"
                    value={overlayValue}
                    onChange={(value) => updateOverlay(spec.key, value)}
                    placeholder={enValue || undefined}
                    help={`custom.${spec.key} · ${activeLocale.toUpperCase()}`}
                    warning={localeWarning}
                  />
                ) : (
                  <AdminTextField
                    label={spec.label}
                    owner="Shopify"
                    value={overlayValue}
                    onChange={(event) => updateOverlay(spec.key, event.target.value)}
                    placeholder={enValue || undefined}
                    help={`custom.${spec.key} · ${activeLocale.toUpperCase()}`}
                    warning={localeWarning}
                  />
                )
              ) : null}
            </div>
          );
        })}
      </div>
    </AdminSectionCard>
  );
}
