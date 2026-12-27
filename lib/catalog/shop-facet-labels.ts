import type { Locale } from "@/lib/i18n/locales";
import {
  parseCharacteristicTextOverlay,
  resolveCharacteristicDisplayValue,
  type ProductCharacteristicValue,
} from "@/lib/products/characteristics";

/**
 * Buyer-facing labels for closed shop facet vocabularies.
 *
 * Filter *keys* stay English/canonical (URL + Prisma match on
 * `productType`, `shopifyCategoryId`, `ProductCharacteristic.textValue`).
 * Only the displayed label localizes — same split as
 * `characteristicLabel` for passport field names.
 *
 * Sync contract (category leaf + product type):
 * - EN identity: Shopify SoT (`shopifyCategoryId` / `productType`).
 * - Category translations: Standard Product Taxonomy is not a
 *   TranslatableResourceType → Synarava `TaxonomyValueLabel` overlays only.
 * - Product type: Shopify PRODUCT `product_type` translations are pulled into
 *   shared overlays when present; Synarava fills gaps. No push of shared
 *   overlays to Shopify (existing registerProductTranslation omits product_type).
 *
 * Resolution (non-en): DB overlay map → this code dictionary → English.
 * Characteristic TEXT overlays still win for material/finish/origin.
 */

/** Category leaf + product-type vocabulary (seeded into TaxonomyValueLabel). */
export const JEWELRY_TAXONOMY_VALUE_TRANSLATIONS: Partial<Record<Locale, Record<string, string>>> = {
  pt: {
    Jewelry: "Joalharia",
    Brooches: "Broches",
    "Brooches & Lapel Pins": "Broches e alfinetes",
    Necklaces: "Colares",
    Earrings: "Brincos",
    Bracelets: "Pulseiras",
    Rings: "Anéis",
    "Hair Accessories": "Acessórios para cabelo",
    "Beaded Necklace": "Colar de contas",
    "Pendant Necklace": "Colar com pendente",
    "Bangle Bracelet": "Pulseira rígida",
    "Beaded Bracelet": "Pulseira de contas",
    "Chain Bracelet": "Pulseira de corrente",
    "Bag Charm": "Charm para mala",
    "Bag Scarf": "Lenço para mala",
    "Creative Thread Set": "Conjunto de linhas criativas",
    "Eyeglass Chain": "Cordão para óculos",
    "Hoop Earrings": "Argolas",
    "Colar de Pérolas": "Colar de pérolas",
    Necklace: "Colar",
    Bracelet: "Pulseira",
    Earring: "Brinco",
    Ring: "Anel",
    Brooch: "Broche",
  },
  ru: {
    Jewelry: "Ювелирные изделия",
    Brooches: "Броши",
    "Brooches & Lapel Pins": "Броши и булавки",
    Necklaces: "Колье",
    Earrings: "Серьги",
    Bracelets: "Браслеты",
    Rings: "Кольца",
    "Hair Accessories": "Аксессуары для волос",
    "Beaded Necklace": "Бусы",
    "Pendant Necklace": "Колье с подвеской",
    "Bangle Bracelet": "Жёсткий браслет",
    "Beaded Bracelet": "Браслет из бусин",
    "Chain Bracelet": "Цепочный браслет",
    "Bag Charm": "Шарм для сумки",
    "Bag Scarf": "Шарф для сумки",
    "Creative Thread Set": "Набор творческих ниток",
    "Eyeglass Chain": "Цепочка для очков",
    "Hoop Earrings": "Серьги-кольца",
    "Colar de Pérolas": "Жемчужное колье",
    Necklace: "Колье",
    Bracelet: "Браслет",
    Earring: "Серьга",
    Ring: "Кольцо",
    Brooch: "Брошь",
  },
  es: {
    Jewelry: "Joyería",
    Brooches: "Broches",
    "Brooches & Lapel Pins": "Broches y alfileres",
    Necklaces: "Collares",
    Earrings: "Pendientes",
    Bracelets: "Pulseras",
    Rings: "Anillos",
    "Hair Accessories": "Accesorios para el cabello",
    "Beaded Necklace": "Collar de cuentas",
    "Pendant Necklace": "Collar con colgante",
    "Bangle Bracelet": "Pulsera rígida",
    "Beaded Bracelet": "Pulsera de cuentas",
    "Chain Bracelet": "Pulsera de cadena",
    "Bag Charm": "Charm para bolso",
    "Bag Scarf": "Pañuelo para bolso",
    "Creative Thread Set": "Set de hilos creativos",
    "Eyeglass Chain": "Cadena para gafas",
    "Hoop Earrings": "Aros",
    "Colar de Pérolas": "Collar de perlas",
    Necklace: "Collar",
    Bracelet: "Pulsera",
    Earring: "Pendiente",
    Ring: "Anillo",
    Brooch: "Broche",
  },
  fr: {
    Jewelry: "Bijoux",
    Brooches: "Broches",
    "Brooches & Lapel Pins": "Broches et épingles",
    Necklaces: "Colliers",
    Earrings: "Boucles d’oreilles",
    Bracelets: "Bracelets",
    Rings: "Bagues",
    "Hair Accessories": "Accessoires pour cheveux",
    "Beaded Necklace": "Collier de perles",
    "Pendant Necklace": "Collier pendentif",
    "Bangle Bracelet": "Bracelet jonc",
    "Beaded Bracelet": "Bracelet de perles",
    "Chain Bracelet": "Bracelet chaîne",
    "Bag Charm": "Charm de sac",
    "Bag Scarf": "Foulard de sac",
    "Creative Thread Set": "Set de fils créatifs",
    "Eyeglass Chain": "Chaîne pour lunettes",
    "Hoop Earrings": "Créoles",
    "Colar de Pérolas": "Collier de perles",
    Necklace: "Collier",
    Bracelet: "Bracelet",
    Earring: "Boucle d’oreille",
    Ring: "Bague",
    Brooch: "Broche",
  },
  it: {
    Jewelry: "Gioielli",
    Brooches: "Spille",
    "Brooches & Lapel Pins": "Spille e fermagli",
    Necklaces: "Collane",
    Earrings: "Orecchini",
    Bracelets: "Bracciali",
    Rings: "Anelli",
    "Hair Accessories": "Accessori per capelli",
    "Beaded Necklace": "Collana di perline",
    "Pendant Necklace": "Collana con pendente",
    "Bangle Bracelet": "Bracciale rigido",
    "Beaded Bracelet": "Bracciale di perline",
    "Chain Bracelet": "Bracciale a catena",
    "Bag Charm": "Charm per borsa",
    "Bag Scarf": "Foulard per borsa",
    "Creative Thread Set": "Set di fili creativi",
    "Eyeglass Chain": "Catenella per occhiali",
    "Hoop Earrings": "Orecchini a cerchio",
    "Colar de Pérolas": "Collana di perle",
    Necklace: "Collana",
    Bracelet: "Bracciale",
    Earring: "Orecchino",
    Ring: "Anello",
    Brooch: "Spilla",
  },
};

/** Passport material / finish / origin common values (code-map fallback only). */
export const JEWELRY_PASSPORT_VALUE_TRANSLATIONS: Partial<Record<Locale, Record<string, string>>> = {
  pt: {
    Pearl: "Pérola",
    "Crystal pearl": "Pérola de cristal",
    "Artificial pearls": "Pérolas artificiais",
    "Natural pearl": "Pérola natural",
    "Freshwater pearl": "Pérola de água doce",
    "Jewellery beading wire": "Fio de contas",
    "jewellery beading wire": "Fio de contas",
    Metal: "Metal",
    Brass: "Latão",
    Gold: "Ouro",
    Silver: "Prata",
    "316L stainless steel": "Aço inoxidável 316L",
    "304L stainless steel": "Aço inoxidável 304L",
    "304 stainless steel": "Aço inoxidável 304",
    "Stainless steel": "Aço inoxidável",
    "Natural steel": "Aço natural",
    "Acrylic beads": "Contas acrílicas",
    "Resin beads": "Contas de resina",
    Acetate: "Acetato",
    "100% cotton thread": "Fio de algodão 100%",
    "transparent nylon elastic cord": "Cordão elástico de nylon transparente",
    "18K Gold PVD": "PVD ouro 18K",
    "18K gold PVD": "PVD ouro 18K",
    "18K Gold PVD details": "PVD ouro 18K",
    "24K gold PVD": "PVD ouro 24K",
    "White / gold": "Branco / ouro",
    White: "Branco",
    Black: "Preto",
  },
  ru: {
    Pearl: "Жемчуг",
    "Crystal pearl": "Хрустальный жемчуг",
    "Artificial pearls": "Искусственный жемчуг",
    "Natural pearl": "Натуральный жемчуг",
    "Freshwater pearl": "Речной жемчуг",
    "Jewellery beading wire": "Ювелирный тросик",
    "jewellery beading wire": "Ювелирный тросик",
    Metal: "Металл",
    Brass: "Латунь",
    Gold: "Золото",
    Silver: "Серебро",
    "316L stainless steel": "Нержавеющая сталь 316L",
    "304L stainless steel": "Нержавеющая сталь 304L",
    "304 stainless steel": "Нержавеющая сталь 304",
    "Stainless steel": "Нержавеющая сталь",
    "Natural steel": "Натуральная сталь",
    "Acrylic beads": "Акриловые бусины",
    "Resin beads": "Бусины из смолы",
    Acetate: "Ацетат",
    "100% cotton thread": "100% хлопковая нить",
    "transparent nylon elastic cord": "Прозрачный нейлоновый эластичный шнур",
    "18K Gold PVD": "PVD золото 18K",
    "18K gold PVD": "PVD золото 18K",
    "18K Gold PVD details": "PVD золото 18K",
    "24K gold PVD": "PVD золото 24K",
    "White / gold": "Белый / золото",
    White: "Белый",
    Black: "Чёрный",
  },
  es: {
    Pearl: "Perla",
    "Crystal pearl": "Perla de cristal",
    "Artificial pearls": "Perlas artificiales",
    "Natural pearl": "Perla natural",
    "Freshwater pearl": "Perla de agua dulce",
    "Jewellery beading wire": "Hilo para cuentas",
    "jewellery beading wire": "Hilo para cuentas",
    Metal: "Metal",
    Brass: "Latón",
    Gold: "Oro",
    Silver: "Plata",
    "316L stainless steel": "Acero inoxidable 316L",
    "304L stainless steel": "Acero inoxidable 304L",
    "304 stainless steel": "Acero inoxidable 304",
    "Stainless steel": "Acero inoxidable",
    "Natural steel": "Acero natural",
    "Acrylic beads": "Cuentas acrílicas",
    "Resin beads": "Cuentas de resina",
    Acetate: "Acetato",
    "100% cotton thread": "Hilo de algodón 100%",
    "transparent nylon elastic cord": "Cordón elástico de nylon transparente",
    "18K Gold PVD": "PVD oro 18K",
    "18K gold PVD": "PVD oro 18K",
    "18K Gold PVD details": "PVD oro 18K",
    "24K gold PVD": "PVD oro 24K",
    "White / gold": "Blanco / oro",
    White: "Blanco",
    Black: "Negro",
  },
  fr: {
    Pearl: "Perle",
    "Crystal pearl": "Perle de cristal",
    "Artificial pearls": "Perles artificielles",
    "Natural pearl": "Perle naturelle",
    "Freshwater pearl": "Perle d’eau douce",
    "Jewellery beading wire": "Fil de perlage",
    "jewellery beading wire": "Fil de perlage",
    Metal: "Métal",
    Brass: "Laiton",
    Gold: "Or",
    Silver: "Argent",
    "316L stainless steel": "Acier inoxydable 316L",
    "304L stainless steel": "Acier inoxydable 304L",
    "304 stainless steel": "Acier inoxydable 304",
    "Stainless steel": "Acier inoxydable",
    "Natural steel": "Acier naturel",
    "Acrylic beads": "Perles acryliques",
    "Resin beads": "Perles de résine",
    Acetate: "Acétate",
    "100% cotton thread": "Fil de coton 100%",
    "transparent nylon elastic cord": "Cordon élastique en nylon transparent",
    "18K Gold PVD": "PVD or 18K",
    "18K gold PVD": "PVD or 18K",
    "18K Gold PVD details": "PVD or 18K",
    "24K gold PVD": "PVD or 24K",
    "White / gold": "Blanc / or",
    White: "Blanc",
    Black: "Noir",
  },
  it: {
    Pearl: "Perla",
    "Crystal pearl": "Perla di cristallo",
    "Artificial pearls": "Perle artificiali",
    "Natural pearl": "Perla naturale",
    "Freshwater pearl": "Perla d’acqua dolce",
    "Jewellery beading wire": "Filo per perline",
    "jewellery beading wire": "Filo per perline",
    Metal: "Metallo",
    Brass: "Ottone",
    Gold: "Oro",
    Silver: "Argento",
    "316L stainless steel": "Acciaio inossidabile 316L",
    "304L stainless steel": "Acciaio inossidabile 304L",
    "304 stainless steel": "Acciaio inossidabile 304",
    "Stainless steel": "Acciaio inossidabile",
    "Natural steel": "Acciaio naturale",
    "Acrylic beads": "Perline acriliche",
    "Resin beads": "Perline in resina",
    Acetate: "Acetato",
    "100% cotton thread": "Filo di cotone 100%",
    "transparent nylon elastic cord": "Cordoncino elastico in nylon trasparente",
    "18K Gold PVD": "PVD oro 18K",
    "18K gold PVD": "PVD oro 18K",
    "18K Gold PVD details": "PVD oro 18K",
    "24K gold PVD": "PVD oro 24K",
    "White / gold": "Bianco / oro",
    White: "Bianco",
    Black: "Nero",
  },
};

/** Full shipped dictionary (taxonomy + passport). Kept for tests / fallback. */
const JEWELRY_FACET_VALUE_TRANSLATIONS: Partial<Record<Locale, Record<string, string>>> = {
  pt: {
    ...JEWELRY_TAXONOMY_VALUE_TRANSLATIONS.pt,
    ...JEWELRY_PASSPORT_VALUE_TRANSLATIONS.pt,
  },
  ru: {
    ...JEWELRY_TAXONOMY_VALUE_TRANSLATIONS.ru,
    ...JEWELRY_PASSPORT_VALUE_TRANSLATIONS.ru,
  },
  es: {
    ...JEWELRY_TAXONOMY_VALUE_TRANSLATIONS.es,
    ...JEWELRY_PASSPORT_VALUE_TRANSLATIONS.es,
  },
  fr: {
    ...JEWELRY_TAXONOMY_VALUE_TRANSLATIONS.fr,
    ...JEWELRY_PASSPORT_VALUE_TRANSLATIONS.fr,
  },
  it: {
    ...JEWELRY_TAXONOMY_VALUE_TRANSLATIONS.it,
    ...JEWELRY_PASSPORT_VALUE_TRANSLATIONS.it,
  },
};

function lookupFacetLabel(
  value: string,
  locale: Locale,
  overlays?: Map<string, string> | null,
): string | undefined {
  const direct = overlays?.get(value) ?? JEWELRY_FACET_VALUE_TRANSLATIONS[locale]?.[value];
  if (direct) return direct;
  // Shopify tags / free-form metafields often differ only by case from the dictionary.
  const lower = value.toLowerCase();
  if (overlays) {
    for (const [key, label] of overlays) {
      if (key.toLowerCase() === lower) return label;
    }
  }
  const dictionary = JEWELRY_FACET_VALUE_TRANSLATIONS[locale];
  if (!dictionary) return undefined;
  for (const [key, label] of Object.entries(dictionary)) {
    if (key.toLowerCase() === lower) return label;
  }
  return undefined;
}

/** Locale display label for a canonical EN facet value (category leaf, type, material…). */
export function localizeShopFacetValue(
  value: string,
  locale: Locale,
  overlays?: Map<string, string> | null,
): string {
  const trimmed = value.trim();
  if (!trimmed || locale === "en") return trimmed;
  const direct = lookupFacetLabel(trimmed, locale, overlays);
  if (direct) return direct;
  // Compound material lines from Shopify specs: "A / B / C".
  if (trimmed.includes(" / ")) {
    const parts = trimmed.split(" / ").map((part) => part.trim()).filter(Boolean);
    if (parts.length > 1) {
      return parts
        .map((part) => localizeShopFacetValue(part, locale, overlays))
        .join(" / ");
    }
  }
  return trimmed;
}

/**
 * Build EN textValue → locale label for one characteristic key from product
 * passport overlays. First non-empty overlay for a given EN value wins.
 */
export function buildCharacteristicFacetLabelMap(
  rows: Array<{
    key: string;
    textValue: string | null;
    details: unknown;
  }>,
  characteristicKey: string,
  locale: Locale,
): Map<string, string> {
  const labels = new Map<string, string>();
  if (locale === "en") return labels;

  for (const row of rows) {
    if (row.key !== characteristicKey) continue;
    const en = row.textValue?.trim();
    if (!en || labels.has(en)) continue;
    const overlay = parseCharacteristicTextOverlay(row.details)[characteristicKey]?.trim();
    if (overlay) labels.set(en, overlay);
  }
  return labels;
}

/** Resolve a characteristic facet option label: overlay → dictionary → EN. */
export function characteristicFacetLabel(
  enValue: string,
  locale: Locale,
  overlayByEnValue?: Map<string, string>,
): string {
  const trimmed = enValue.trim();
  if (!trimmed) return trimmed;
  return overlayByEnValue?.get(trimmed) ?? localizeShopFacetValue(trimmed, locale);
}

/**
 * PDP spec value: Shopify/Passport TEXT overlay → jewelry dictionary → EN.
 * Matches shop filter resolution so RU/PT cards and PDP stay aligned.
 */
export function resolvePdpCharacteristicDisplayValue(
  value: ProductCharacteristicValue,
  locale: Locale,
  textOverlay: Record<string, string> = {},
  taxonomyOverlays?: Map<string, string> | null,
): string {
  const resolved = resolveCharacteristicDisplayValue(value, locale, textOverlay);
  if (value.valueType !== "TEXT") return resolved;
  if (textOverlay[value.key]?.trim()) return resolved;
  return localizeShopFacetValue(resolved, locale, taxonomyOverlays);
}

/**
 * Operational Shopify tags (SKU / handle style) are not buyer vocabulary.
 * Hide them on cards; the shop tag filter is removed for the same reason.
 * SEO keyword tags that duplicate product type / material also stay off cards —
 * listing chips use localized category / productType / material instead.
 */
export function isBuyerFacingTagName(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed) return false;
  // JW-BROOCH-… / sku-like codes
  if (/^[A-Z0-9]{2,}(?:-[A-Z0-9]+){2,}$/i.test(trimmed)) return false;
  if (/^[A-Z]{1,3}-\d{2,}(?:-\d+)*$/i.test(trimmed)) return false;
  const lower = trimmed.toLowerCase();
  if (lower === "synarava") return false;
  // Multi-word Shopify SEO tags that duplicate type / material (cards use locale chips).
  // Single-token curated tags like "Gift" / "Pearl" still pass.
  if (/\s/.test(trimmed)) {
    if (/\b(stainless\s+steel|sterling|pvd|gold|silver|pearl|bead|nylon|cotton|brass|steel)\b/i.test(lower)) {
      return false;
    }
    if (/\b(bracelet|necklace|earring|brooch|bangle|charm|scarf|chain|hoop)\b/i.test(lower)) {
      return false;
    }
    if (/\b(jewellery|jewelry|accessory|handbag|bag)\b/i.test(lower)) return false;
  } else if (/^(bracelet|necklace|earring|earrings|brooch|bangle|charm|scarf|chain|hoop|jewellery|jewelry)$/i.test(lower)) {
    return false;
  }
  return true;
}

export function buyerFacingTagNames(names: string[]): string[] {
  return names.filter(isBuyerFacingTagName);
}
