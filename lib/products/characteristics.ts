import type { CharacteristicValueType } from "@prisma/client";
import type { Locale } from "@/lib/i18n/locales";
import { readLocaleField } from "@/lib/i18n/admin-locale-fields";

/**
 * Full jewelry characteristic vocabulary (Shopify-owned + Synarava-only).
 * Shopify-owned keys are edited on Product (custom.*) — see shopify-product-specs.
 * Synarava Passport UI + synarava.* Push use PASSPORT_CHARACTERISTICS only.
 *
 * Labels / groups / units are code dictionaries (no Shopify sync).
 * TEXT values may be overlaid per locale on ProductTranslation.details.characteristics;
 * NUMBER / BOOLEAN stay on ProductCharacteristic (EN source for Push).
 */
export const PRODUCT_CHARACTERISTICS = [
  { key: "size", label: "Size", group: "Dimensions & fit", type: "TEXT", filterable: true },
  { key: "fit_notes", label: "Fit notes", group: "Dimensions & fit", type: "TEXT", multiline: true, filterable: false },
  { key: "chain_length", label: "Chain length", group: "Dimensions & fit", type: "NUMBER", unit: "cm" },
  { key: "adjustable_length", label: "Adjustable length", group: "Dimensions & fit", type: "NUMBER", unit: "cm" },
  { key: "piece_weight", label: "Weight per piece", group: "Dimensions & fit", type: "NUMBER", unit: "g" },
  { key: "material", label: "Primary material", group: "Materials & construction", type: "TEXT", filterable: true },
  { key: "metal", label: "Metal", group: "Materials & construction", type: "TEXT", filterable: true },
  { key: "stone_type", label: "Stone / gem", group: "Materials & construction", type: "TEXT", filterable: true },
  { key: "color", label: "Color", group: "Materials & construction", type: "TEXT", filterable: true },
  { key: "finish", label: "Finish", group: "Materials & construction", type: "TEXT", filterable: true },
  { key: "plating", label: "Plating", group: "Materials & construction", type: "TEXT", filterable: true },
  { key: "origin", label: "Country / region of origin", group: "Materials & construction", type: "TEXT", filterable: true },
  { key: "care_instructions", label: "Care instructions", group: "Care", type: "TEXT", multiline: true, filterable: false },
  { key: "reach_certified", label: "REACH certified", group: "Compliance", type: "BOOLEAN", certificate: true },
  { key: "lead_free", label: "Lead free", group: "Compliance", type: "BOOLEAN" },
  { key: "cadmium_free", label: "Cadmium free", group: "Compliance", type: "BOOLEAN" },
  { key: "nickel_free", label: "Nickel-free release", group: "Compliance", type: "BOOLEAN" },
] as const;

/** Characteristic keys owned by Shopify (Product tab / Pull) — not Passport UI. */
export const SHOPIFY_OWNED_CHARACTERISTIC_KEYS = [
  "material",
  "care_instructions",
  "finish",
  "fit_notes",
  "color",
  "metal",
  "stone_type",
  "plating",
  "size",
  "origin",
] as const;

const SHOPIFY_OWNED_KEY_SET = new Set<string>(SHOPIFY_OWNED_CHARACTERISTIC_KEYS);

export function isShopifyOwnedCharacteristicKey(key: string): boolean {
  return SHOPIFY_OWNED_KEY_SET.has(key);
}

/**
 * Passport keys Shopify has no field for: never pushed, pulled, or counted as
 * a change waiting for Push. Shopify's own weight is the whole product.
 */
const SYNARAVA_LOCAL_KEY_SET = new Set<string>(["piece_weight"]);

export function isSynaravaLocalCharacteristicKey(key: string): boolean {
  return SYNARAVA_LOCAL_KEY_SET.has(key);
}

/** Synarava-only passport fields — editable under Synarava → Passport. */
export const PASSPORT_CHARACTERISTICS = PRODUCT_CHARACTERISTICS.filter(
  (item) => !isShopifyOwnedCharacteristicKey(item.key),
);

export const PRODUCT_CHARACTERISTIC_GROUPS = Array.from(
  new Set(PRODUCT_CHARACTERISTICS.map((item) => item.group)),
);

export const PASSPORT_CHARACTERISTIC_GROUPS = Array.from(
  new Set(PASSPORT_CHARACTERISTICS.map((item) => item.group)),
);

export const PRODUCT_CHARACTERISTIC_TEXT_KEYS = PRODUCT_CHARACTERISTICS
  .filter((item) => item.type === "TEXT")
  .map((item) => item.key);

export const PASSPORT_CHARACTERISTIC_TEXT_KEYS = PASSPORT_CHARACTERISTICS
  .filter((item) => item.type === "TEXT")
  .map((item) => item.key);

// Merchant-owned characteristic taxonomy is code-defined, not admin-editable
// (see docs/wiki/translation-field-registry.md).
const CHARACTERISTIC_GROUP_LABEL_TRANSLATIONS: Partial<Record<Locale, Record<string, string>>> = {
  pt: {
    "Dimensions & fit": "Dimensões e ajuste",
    "Materials & construction": "Materiais e construção",
    Care: "Cuidados",
    Compliance: "Conformidade",
  },
  ru: {
    "Dimensions & fit": "Размеры и посадка",
    "Materials & construction": "Материалы и конструкция",
    Care: "Уход",
    Compliance: "Соответствие",
  },
  es: {
    "Dimensions & fit": "Dimensiones y ajuste",
    "Materials & construction": "Materiales y construcción",
    Care: "Cuidado",
    Compliance: "Cumplimiento",
  },
  fr: {
    "Dimensions & fit": "Dimensions et ajustement",
    "Materials & construction": "Matériaux et construction",
    Care: "Entretien",
    Compliance: "Conformité",
  },
  it: {
    "Dimensions & fit": "Dimensioni e vestibilità",
    "Materials & construction": "Materiali e costruzione",
    Care: "Cura",
    Compliance: "Conformità",
  },
};

const CHARACTERISTIC_LABEL_TRANSLATIONS: Partial<Record<Locale, Record<string, string>>> = {
  pt: {
    size: "Tamanho",
    fit_notes: "Notas de ajuste",
    chain_length: "Comprimento da corrente",
    adjustable_length: "Comprimento ajustável",
    piece_weight: "Peso por peça",
    material: "Material principal",
    metal: "Metal",
    stone_type: "Pedra / gema",
    color: "Cor",
    finish: "Acabamento",
    plating: "Banho (revestimento)",
    origin: "País / região de origem",
    care_instructions: "Instruções de cuidado",
    reach_certified: "Certificado REACH",
    lead_free: "Sem chumbo",
    cadmium_free: "Sem cádmio",
    nickel_free: "Libertação sem níquel",
  },
  ru: {
    size: "Размер",
    fit_notes: "Заметки по посадке",
    chain_length: "Длина цепочки",
    adjustable_length: "Регулируемая длина",
    piece_weight: "Вес одной штуки",
    material: "Основной материал",
    metal: "Металл",
    stone_type: "Камень / самоцвет",
    color: "Цвет",
    finish: "Отделка",
    plating: "Покрытие",
    origin: "Страна / регион происхождения",
    care_instructions: "Инструкции по уходу",
    reach_certified: "Сертификат REACH",
    lead_free: "Без свинца",
    cadmium_free: "Без кадмия",
    nickel_free: "Без выделения никеля",
  },
  es: {
    size: "Talla",
    fit_notes: "Notas de ajuste",
    chain_length: "Longitud de la cadena",
    adjustable_length: "Longitud ajustable",
    piece_weight: "Peso por pieza",
    material: "Material principal",
    metal: "Metal",
    stone_type: "Piedra / gema",
    color: "Color",
    finish: "Acabado",
    plating: "Chapado",
    origin: "País / región de origen",
    care_instructions: "Instrucciones de cuidado",
    reach_certified: "Certificado REACH",
    lead_free: "Sin plomo",
    cadmium_free: "Sin cadmio",
    nickel_free: "Sin liberación de níquel",
  },
  fr: {
    size: "Taille",
    fit_notes: "Notes d’ajustement",
    chain_length: "Longueur de chaîne",
    adjustable_length: "Longueur réglable",
    piece_weight: "Poids par pièce",
    material: "Matière principale",
    metal: "Métal",
    stone_type: "Pierre / gemme",
    color: "Couleur",
    finish: "Finition",
    plating: "Placage",
    origin: "Pays / région d’origine",
    care_instructions: "Conseils d’entretien",
    reach_certified: "Certifié REACH",
    lead_free: "Sans plomb",
    cadmium_free: "Sans cadmium",
    nickel_free: "Sans libération de nickel",
  },
  it: {
    size: "Taglia",
    fit_notes: "Note di vestibilità",
    chain_length: "Lunghezza della catena",
    adjustable_length: "Lunghezza regolabile",
    piece_weight: "Peso per pezzo",
    material: "Materiale principale",
    metal: "Metallo",
    stone_type: "Pietra / gemma",
    color: "Colore",
    finish: "Finitura",
    plating: "Placcatura",
    origin: "Paese / regione di origine",
    care_instructions: "Istruzioni di cura",
    reach_certified: "Certificato REACH",
    lead_free: "Senza piombo",
    cadmium_free: "Senza cadmio",
    nickel_free: "Senza rilascio di nichel",
  },
};

/** Canonical unit strings (definition.unit) → locale display. */
const CHARACTERISTIC_UNIT_TRANSLATIONS: Partial<Record<Locale, Record<string, string>>> = {
  pt: { cm: "cm", g: "g" },
  ru: { cm: "см", g: "г" },
  es: { cm: "cm", g: "g" },
  fr: { cm: "cm", g: "g" },
  it: { cm: "cm", g: "g" },
};

/** Locale-aware label for a characteristic key — falls back to the English source. */
export function characteristicLabel(key: string, fallbackLabel: string, locale: Locale): string {
  return CHARACTERISTIC_LABEL_TRANSLATIONS[locale]?.[key] ?? fallbackLabel;
}

export function characteristicGroupLabel(group: string, locale: Locale): string {
  return CHARACTERISTIC_GROUP_LABEL_TRANSLATIONS[locale]?.[group] ?? group;
}

/** Locale-aware unit for a canonical unit code (`cm`, `g`). Falls back to the code itself. */
export function characteristicUnit(unit: string | null | undefined, locale: Locale): string {
  if (!unit) return "";
  return CHARACTERISTIC_UNIT_TRANSLATIONS[locale]?.[unit] ?? unit;
}

export function isTextCharacteristicKey(key: string): boolean {
  return (PRODUCT_CHARACTERISTIC_TEXT_KEYS as readonly string[]).includes(key);
}

/** Form / details JSON field key for a passport characteristic (`characteristic_material`). */
export function characteristicFormKey(key: string): string {
  return `characteristic_${key}`;
}

/**
 * Parse locale TEXT overlays from ProductTranslation.details.characteristics.
 * Only known TEXT keys; empty strings dropped.
 */
export function parseCharacteristicTextOverlay(details: unknown): Record<string, string> {
  if (!details || typeof details !== "object" || Array.isArray(details)) return {};
  const raw = (details as Record<string, unknown>).characteristics;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const key of PRODUCT_CHARACTERISTIC_TEXT_KEYS) {
    const value = (raw as Record<string, unknown>)[key];
    if (typeof value === "string" && value.trim()) out[key] = value.trim();
  }
  return out;
}

export type ProductCharacteristicKey = (typeof PRODUCT_CHARACTERISTICS)[number]["key"];

export type ProductCharacteristicValue = {
  key: string;
  label: string;
  group: string;
  valueType: CharacteristicValueType;
  textValue: string | null;
  numberValue: number | null;
  booleanValue: boolean | null;
  unit: string | null;
  certificateUrl: string | null;
  sortOrder: number;
};

/**
 * Reads Synarava Passport fields from the product form
 * (`characteristic_<key>`), and drops empty rows.
 * Shopify-owned specs are edited as `custom.*` on Product — not here.
 * Always reads the EN (unprefixed) field names — locale TEXT overlays are
 * separate (`readCharacteristicTextOverlayFromForm`).
 */
export function parseCharacteristicsForm(formData: FormData) {
  return PASSPORT_CHARACTERISTICS.flatMap((definition, sortOrder) => {
    const field = characteristicFormKey(definition.key);
    const raw = String(formData.get(field) ?? "").trim();
    const valueType = definition.type as CharacteristicValueType;
    const booleanValue = valueType === "BOOLEAN" ? formData.get(field) === "on" : null;
    const numberValue = valueType === "NUMBER" && raw !== "" ? Number(raw) : null;
    const certificateUrl = "certificate" in definition
      ? String(formData.get(`${field}_certificate`) ?? "").trim() || null
      : null;

    if (valueType === "NUMBER" && (numberValue == null || !Number.isFinite(numberValue))) return [];
    if (valueType === "TEXT" && !raw) return [];
    if (valueType === "BOOLEAN" && !booleanValue && !certificateUrl) return [];

    return [{
      key: definition.key,
      label: definition.label,
      group: definition.group,
      valueType,
      textValue: valueType === "TEXT" ? raw : null,
      numberValue,
      booleanValue,
      unit: "unit" in definition ? definition.unit : null,
      certificateUrl,
      searchable: true,
      filterable: "filterable" in definition ? Boolean(definition.filterable) : true,
      sortOrder,
    }];
  });
}

/**
 * Locale TEXT overlays from FormData (`ptCharacteristic_material`, …).
 * Only TEXT keys; used when saving ProductTranslation.details.
 */
export function readCharacteristicTextOverlayFromForm(formData: FormData, locale: string, sourceLocale = "en"): Record<string, string> {
  if (locale === sourceLocale) return {};
  const out: Record<string, string> = {};
  for (const key of PRODUCT_CHARACTERISTIC_TEXT_KEYS) {
    const value = readLocaleField(formData, locale, characteristicFormKey(key), sourceLocale);
    if (value) out[key] = value;
  }
  return out;
}

const BOOLEAN_LABELS: Partial<Record<Locale, { yes: string; no: string }>> = {
  en: { yes: "Yes", no: "No" },
  pt: { yes: "Sim", no: "Não" },
  ru: { yes: "Да", no: "Нет" },
  es: { yes: "Sí", no: "No" },
  fr: { yes: "Oui", no: "Non" },
  it: { yes: "Sì", no: "No" },
};

export function characteristicDisplayValue(value: ProductCharacteristicValue, locale: Locale = "en") {
  if (value.valueType === "BOOLEAN") {
    const labels = BOOLEAN_LABELS[locale] ?? BOOLEAN_LABELS.en ?? { yes: "Yes", no: "No" };
    return value.booleanValue ? labels.yes : labels.no;
  }
  if (value.valueType === "NUMBER") {
    const unit = characteristicUnit(value.unit, locale);
    return `${value.numberValue ?? ""}${unit ? ` ${unit}` : ""}`.trim();
  }
  return value.textValue ?? "";
}

/**
 * Resolve PDP display value: TEXT uses locale overlay when present, else EN text.
 * NUMBER / BOOLEAN always use the shared ProductCharacteristic row.
 */
export function resolveCharacteristicDisplayValue(
  value: ProductCharacteristicValue,
  locale: Locale,
  textOverlay: Record<string, string> = {},
): string {
  if (value.valueType === "TEXT") {
    const overlay = textOverlay[value.key]?.trim();
    if (overlay) return overlay;
    return value.textValue ?? "";
  }
  return characteristicDisplayValue(value, locale);
}

export function buildProductSearchDocument(input: {
  name: string;
  sku: string;
  slug: string;
  description?: string | null;
  shortDescription?: string | null;
  materialLine?: string | null;
  tags?: string[];
  characteristics: ReturnType<typeof parseCharacteristicsForm> | ProductCharacteristicValue[];
}) {
  return [
    input.name,
    input.sku,
    input.slug,
    input.description,
    input.shortDescription,
    input.materialLine,
    ...(input.tags ?? []),
    ...input.characteristics.flatMap((item) => [item.label, characteristicDisplayValue(item as ProductCharacteristicValue)]),
  ].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
}
