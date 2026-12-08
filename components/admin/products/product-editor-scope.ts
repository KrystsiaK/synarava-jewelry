import type { ProductEditorSection } from "@/components/admin/products/product-editor-tabs";
import { isShopifyProductSpecFormField } from "@/lib/products/shopify-product-specs";
import {
  customMetafieldFieldBelongsToLocale,
  isCustomMetafieldFormField,
} from "@/lib/shopify/product-metafields-shared";

export const SOURCE_LOCALE = "en";

/** One branch in the product → locale → section sync tree. */
export type ProductEditorBranch =
  | { level: "product" }
  | { level: "locale"; locale: string }
  | { level: "section"; locale: string; section: ProductEditorSection };

/** Inventory / media / shopify / price are shared across languages.
 * Metafields + Passport are locale-scoped: EN owns source values; PT/RU own text overlays. */
export function isSharedSection(section: ProductEditorSection): boolean {
  return (
    section === "inventory"
    || section === "media"
    || section === "shopify"
    || section === "price"
    || section === "pairs"
  );
}

export function isLocaleSection(section: ProductEditorSection): boolean {
  return section === "essentials"
    || section === "details"
    || section === "passport"
    || section === "metafields";
}

const ALWAYS_FROM_CURRENT = new Set([
  "productId",
]);

/** Fields required by saveProductAction validation — always present from current or baseline. */
const REQUIRED_FIELDS = new Set(["name", "slug", "sku", "price", "stockOnHand", "workflowState"]);

const ESSENTIALS_SHARED = [
  "name", "slug", "vendor", "productType", "tags",
  "collectionSlug", "workflowState",
  "shopifyCategoryId", "shopifyCategoryName",
];
/** Shopify description + SEO + title/handle; reviewed flag rides with locale Product tab. */
const ESSENTIALS_LOCALE = [
  "title",
  "description", "seoTitle", "seoDescription", "reviewed",
];
/** compareAt + cost are Shopify-edit-only (AdminReadonlyField) — not in FormData / dirty scope. */
const PRICE_SHARED = ["price", "taxable"];
const MEDIA_SHARED = ["existingImageUrl", "removeImage", "imageFile"];
/** Primary-variant inventory editable on Inventory tab. */
const INVENTORY_SHARED = ["sku", "stockOnHand"];
/** Synarava Product page copy (not Shopify description). */
const DETAILS_LOCALE = [
  "shortDescription", "materialLine",
  "symbolismLabel", "symbolismTitle", "symbolismBody", "symbolismBody2",
];
const DETAILS_LOCALE_PREFIXES = [
  "materialsEyebrow", "materialsTitle", "materialTitle", "materialBody",
  "processEyebrow", "processTitle", "processStatValue", "processStatLabel",
  "lookbookEyebrow", "lookbookTitle", "lookbookLabel",
];
const DETAILS_SHARED_PREFIXES = [
  "existingMaterialImage", "materialImageFile", "removeMaterialImage",
  "existingProcessMediaImage", "processMediaImageFile", "removeProcessMediaImage",
  "existingLookbookImage", "lookbookImageFile", "removeLookbookImage", "lookbookFeatured",
];
const DETAILS_SHARED = ["seriesLabel", "hideSymbolism"];

function localePrefixed(locale: string, key: string): string {
  if (locale === SOURCE_LOCALE) return key;
  return `${locale}${key.charAt(0).toUpperCase()}${key.slice(1)}`;
}

function matchesLocaleKey(name: string, locale: string, keys: string[]): boolean {
  return keys.some((key) => name === localePrefixed(locale, key));
}

function matchesPrefix(name: string, prefixes: string[]): boolean {
  return prefixes.some((prefix) => name === prefix || name.startsWith(prefix));
}

function matchesLocalePrefix(name: string, locale: string, prefixes: string[]): boolean {
  if (locale === SOURCE_LOCALE) return matchesPrefix(name, prefixes);
  const head = locale.toLowerCase();
  if (!name.toLowerCase().startsWith(head)) return false;
  const rest = name.slice(locale.length);
  const unprefixed = rest.charAt(0).toLowerCase() + rest.slice(1);
  return prefixes.some((prefix) => unprefixed === prefix || unprefixed.startsWith(prefix));
}

function isCharacteristicsField(name: string): boolean {
  return name.startsWith("char_") || name.startsWith("characteristic");
}

function isLocalePrefixedCharacteristicsField(name: string, locale: string): boolean {
  return matchesLocalePrefix(name, locale, ["characteristic_", "char_"]);
}

/**
 * Whether a FormData key belongs to the given section/locale branch.
 * Shared sections ignore locale. Locale sections only take that locale's copy fields
 * plus section-owned shared scalars (e.g. EN essentials own sku/price).
 */
export function fieldBelongsToBranch(
  fieldName: string,
  section: ProductEditorSection,
  locale: string,
): boolean {
  if (ALWAYS_FROM_CURRENT.has(fieldName) || REQUIRED_FIELDS.has(fieldName)) {
    // Required fields are injected separately; still "belong" to their owner section for marking.
    if (section === "essentials") {
      return ESSENTIALS_SHARED.includes(fieldName) || matchesLocaleKey(fieldName, locale, ESSENTIALS_LOCALE);
    }
    if (section === "price") return PRICE_SHARED.includes(fieldName);
    if (section === "inventory") return INVENTORY_SHARED.includes(fieldName);
    return false;
  }

  switch (section) {
    case "essentials":
      return ESSENTIALS_SHARED.includes(fieldName)
        || matchesLocaleKey(fieldName, locale, ESSENTIALS_LOCALE)
        // Shopify product specs (`custom.material`, …) are edited on Product.
        || isShopifyProductSpecFormField(fieldName, locale);
    case "price":
      return PRICE_SHARED.includes(fieldName);
    case "inventory":
      return INVENTORY_SHARED.includes(fieldName);
    case "passport":
      if (locale === SOURCE_LOCALE) {
        // EN owns unprefixed ProductCharacteristic fields only.
        return isCharacteristicsField(fieldName) && !/^(pt|ru)/i.test(fieldName);
      }
      // PT/RU scoped save: TEXT overlays for this locale (EN fields come from baseline).
      return isLocalePrefixedCharacteristicsField(fieldName, locale);
    case "details":
      return DETAILS_SHARED.includes(fieldName)
        || matchesLocaleKey(fieldName, locale, DETAILS_LOCALE)
        || matchesPrefix(fieldName, DETAILS_SHARED_PREFIXES)
        || matchesLocalePrefix(fieldName, locale, DETAILS_LOCALE_PREFIXES);
    case "media":
      // Gallery alts persist via frame ops (lib/products/gallery), not product FormData.
      return MEDIA_SHARED.includes(fieldName);
    case "metafields":
      // Jewelry specs owned by Product tab — avoid duplicate FormData ownership.
      if (isShopifyProductSpecFormField(fieldName, locale) || isShopifyProductSpecFormField(fieldName, "en")) {
        return false;
      }
      return isCustomMetafieldFormField(fieldName)
        && customMetafieldFieldBelongsToLocale(fieldName, locale);
    case "shopify":
      return false;
    default:
      return false;
  }
}

function copyEntry(target: FormData, key: string, value: FormDataEntryValue) {
  if (value instanceof File) {
    if (value.size > 0) target.set(key, value);
    return;
  }
  target.set(key, value);
}

/**
 * Build a save payload that writes only one section/locale branch.
 * Other fields stay at the last saved baseline so unsaved edits in other tabs
 * remain in the DOM but are not persisted yet.
 */
export function buildScopedProductFormData({
  baseline,
  current,
  section,
  locale,
}: {
  baseline: FormData;
  current: FormData;
  section: ProductEditorSection;
  locale: string;
}): FormData {
  const scoped = new FormData();

  for (const [key, value] of baseline.entries()) {
    copyEntry(scoped, key, value);
  }

  for (const key of REQUIRED_FIELDS) {
    const essentialsOwned = section === "essentials"
      && (key === "name" || key === "slug");
    const inventoryOwned = section === "inventory"
      && (key === "sku" || key === "stockOnHand");
    const priceOwned = section === "price" && key === "price";
    const value = ((essentialsOwned || inventoryOwned || priceOwned) ? current.get(key) : null)
      ?? baseline.get(key)
      ?? current.get(key);
    if (typeof value === "string") scoped.set(key, value);
  }

  // workflowState is Product-tab owned; only overwrite from current when saving essentials.
  if (section === "essentials") {
    const workflow = current.get("workflowState");
    if (typeof workflow === "string") scoped.set("workflowState", workflow);
  }

  const productId = current.get("productId") ?? baseline.get("productId");
  if (typeof productId === "string") scoped.set("productId", productId);

  for (const [key, value] of current.entries()) {
    if (fieldBelongsToBranch(key, section, locale) || ALWAYS_FROM_CURRENT.has(key)) {
      copyEntry(scoped, key, value);
    }
  }

  // Unchecked checkboxes are absent from FormData — force the Price-tab value.
  if (section === "price") {
    const taxable = current.get("taxable");
    scoped.set("taxable", taxable === "1" || taxable === "on" ? "1" : "0");
  }

  // Same for Synarava Product page hide-symbolism toggle.
  if (section === "details") {
    const hideSymbolism = current.get("hideSymbolism");
    scoped.set("hideSymbolism", hideSymbolism === "1" || hideSymbolism === "on" ? "1" : "0");
  }

  // Pull projections — never written from the editor FormData.
  scoped.delete("cost");
  scoped.delete("compareAt");

  scoped.set("saveScope", `${locale}:${section}`);
  return scoped;
}

/** Ephemeral UI controls inside the product Save form — never dirty / never save. */
export function isEphemeralProductFormField(name: string): boolean {
  return name === "pairing-search" || name.startsWith("pairing-photo-");
}

export function snapshotFormData(form: HTMLFormElement): FormData {
  const snapshot = new FormData();
  for (const [key, value] of new FormData(form).entries()) {
    if (value instanceof File) continue;
    if (isEphemeralProductFormField(key)) continue;
    snapshot.append(key, value);
  }
  return snapshot;
}

/** Named string fields only (Files already dropped by snapshotFormData). */
export function namedFormFieldValues(data: FormData): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const [key, value] of data.entries()) {
    if (typeof value !== "string") continue;
    const list = out.get(key);
    if (list) list.push(value);
    else out.set(key, [value]);
  }
  return out;
}

/**
 * Align baseline keys with current (async panels mount/unmount named fields).
 * Returns field names whose values differ for keys present in both snapshots.
 */
export function syncBaselineNamedFields(baseline: FormData, current: FormData): string[] {
  const left = namedFormFieldValues(baseline);
  const right = namedFormFieldValues(current);

  for (const key of left.keys()) {
    if (!right.has(key)) baseline.delete(key);
  }
  for (const [key, values] of right) {
    if (!left.has(key)) {
      for (const value of values) baseline.append(key, value);
    }
  }

  const changed: string[] = [];
  for (const [key, values] of right) {
    const prior = left.get(key);
    if (!prior) continue;
    if (prior.length !== values.length || prior.some((value, index) => value !== values[index])) {
      changed.push(key);
    }
  }
  return changed;
}

/** Tab "unsaved" markers from changed named fields via fieldBelongsToBranch. */
export function sectionsDirtyFromFields(
  fieldNames: readonly string[],
  locale: string,
  sections: readonly ProductEditorSection[],
): Set<ProductEditorSection> {
  const dirty = new Set<ProductEditorSection>();
  for (const section of sections) {
    if (fieldNames.some((name) => fieldBelongsToBranch(name, section, locale))) {
      dirty.add(section);
    }
  }
  return dirty;
}

export function localesDirtyFromFields(
  fieldNames: readonly string[],
  localeCodes: readonly string[],
  sections: readonly ProductEditorSection[],
): Set<string> {
  const dirty = new Set<string>();
  const sharedHit = fieldNames.some((name) =>
    sections.some((section) => isSharedSection(section) && fieldBelongsToBranch(name, section, SOURCE_LOCALE)),
  );
  for (const locale of localeCodes) {
    if (sharedHit) {
      dirty.add(locale);
      continue;
    }
    if (fieldNames.some((name) =>
      sections.some((section) => !isSharedSection(section) && fieldBelongsToBranch(name, section, locale)),
    )) {
      dirty.add(locale);
    }
  }
  return dirty;
}
