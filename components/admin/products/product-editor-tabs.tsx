"use client";

import { useState, type ReactNode } from "react";
import { motion, useReducedMotion, type Transition } from "motion/react";
import {
  CircleDollarSign,
  ClipboardList,
  Gem,
  Images,
  Link2,
  Package,
  PackageSearch,
  Store,
  Tags,
  type LucideIcon,
} from "lucide-react";

import {
  AdminSectionTabs,
  type AdminSectionTabGroup,
  type AdminSectionTabItem,
  type AdminSectionTabTone,
} from "@/components/admin/shared/admin-section-tabs";
import { AdminHelp } from "@/components/admin/shared/admin-help";

export type ProductEditorSection =
  | "essentials"
  | "price"
  | "inventory"
  | "metafields"
  | "media"
  | "details"
  | "passport"
  | "pairs"
  | "shopify";

/** Tab strip clusters — Shopify commerce skeleton vs Synarava-only sections. */
export type ProductEditorTabGroupId = "shopify" | "synarava";

type ProductEditorTab = {
  id: ProductEditorSection;
  label: string;
  /** Chip in the strip. Full `label` stays in the accessible name. */
  stripLabel: string;
  shortLabel: string;
  title: string;
  description: string;
  icon: LucideIcon;
  /** Which strip cluster owns this tab. */
  group: ProductEditorTabGroupId;
};

/**
 * Product editor sections.
 *
 * Shopify group = commerce skeleton pulled/pushed from Shopify (more tabs will
 * land here as we mirror Shopify’s product admin field-by-field).
 * Synarava group = editorial sections that exist only in our CMS.
 */
const PRODUCT_EDITOR_TAB_GROUPS: readonly AdminSectionTabGroup[] = [
  { id: "shopify", label: "Shopify", compactLabel: "Shop" },
  { id: "synarava", label: "Synarava", compactLabel: "Syn" },
];

const PRODUCT_EDITOR_TABS: ProductEditorTab[] = [
  {
    id: "essentials",
    label: "Product",
    stripLabel: "Product",
    shortLabel: "Title & organization",
    title: "Product identity",
    description:
      "Title, handle, vendor, product type, tags, description, SEO, category, collection, publish state, and Shopify-owned jewelry specs (material, care, finish, wrist fit, …). Inventory and shipping live on Inventory; other custom metafields on Metafields; Synarava-only passport on Synarava → Passport.",
    icon: PackageSearch,
    group: "shopify",
  },
  {
    id: "price",
    label: "Price",
    stripLabel: "Price",
    shortLabel: "Sell & tax",
    title: "Set the selling price",
    description:
      "Price, compare-at, tax, and cost mirror Shopify’s Price card on the variant. Profit and margin are calculated locally from price and cost.",
    icon: CircleDollarSign,
    group: "shopify",
  },
  {
    id: "inventory",
    label: "Inventory",
    stripLabel: "Stock",
    shortLabel: "Stock & shipping",
    title: "Inventory and shipping",
    description:
      "Primary-variant SKU and available quantity (Save + Push). Location breakdown, barcode, tracking, sell-when-out-of-stock, weight, origin, and HS code come from the last Pull — edit those in Shopify Admin for now. Variants stay on Sync until a Variants tab exists.",
    icon: Package,
    group: "shopify",
  },
  {
    id: "metafields",
    label: "Metafields",
    stripLabel: "Fields",
    shortLabel: "Custom definitions",
    title: "Product metafields",
    description:
      "Merchant-owned Shopify metafields (same as Shopify Admin → Metafields). Add definitions shop-wide and edit this product’s values. Core jewelry specs (material, care, finish, …) are edited on Product; Synarava-only passport under Synarava → Passport.",
    icon: Tags,
    group: "shopify",
  },
  {
    id: "media",
    label: "Media",
    stripLabel: "Media",
    shortLabel: "Gallery & cover",
    title: "Build the product gallery",
    description:
      "Add and order the images customers will browse. The first image becomes the catalog cover and is sent to Shopify first. Gallery changes save immediately.",
    icon: Images,
    group: "shopify",
  },
  {
    id: "shopify",
    label: "Sync",
    stripLabel: "Sync",
    shortLabel: "Push, pull & snapshot",
    title: "Review the commerce connection",
    description:
      "Compare the saved Synarava record with Shopify, push or pull intentional changes, and inspect the last stored commerce snapshot.",
    icon: Store,
    group: "shopify",
  },
  {
    id: "passport",
    label: "Passport",
    stripLabel: "Pass",
    shortLabel: "Jewelry specs",
    title: "Product passport",
    description:
      "Synarava-only parameters (chain lengths, compliance). Shopify-owned material, care, finish, color, and related specs are edited on Product. Save locally; Push mirrors Passport as synarava.* metafields.",
    icon: ClipboardList,
    group: "synarava",
  },
  {
    id: "details",
    label: "Product page",
    stripLabel: "Page",
    shortLabel: "Story & craft",
    title: "Synarava product page",
    description:
      "Synarava-only editorial: short blurb, material line, materials story, process, and lookbook. Not pushed as Shopify description.",
    icon: Gem,
    group: "synarava",
  },
  {
    id: "pairs",
    label: "Pairs",
    stripLabel: "Pairs",
    shortLabel: "Necklace & charms",
    title: "Product pairs",
    description:
      "Link a necklace (base) with charms (addons). Synarava-only — not pushed to Shopify. Pair photos survive gallery sync.",
    icon: Link2,
    group: "synarava",
  },
];

function resolveTabTone(
  id: ProductEditorSection,
  conflictSet: ReadonlySet<ProductEditorSection>,
): AdminSectionTabTone {
  if (conflictSet.has(id)) return "conflict";
  return "default";
}

/** Critically damped settle — Apple “move” response, no overshoot. */
const TAB_OPEN: Transition = { type: "spring", bounce: 0, duration: 0.4 };
const TAB_FADE: Transition = { duration: 0.16, ease: [0.23, 1, 0.32, 1] };

export function ProductEditorTabs({
  active,
  onChange,
  includeShopify = true,
  dirtySections,
  conflictSections,
  embedded = false,
  aside = null,
  children = null,
}: {
  active: ProductEditorSection;
  onChange: (section: ProductEditorSection) => void;
  includeShopify?: boolean;
  /** Sections with unsaved edits — amber dirty dot. */
  dirtySections?: ReadonlySet<ProductEditorSection> | readonly ProductEditorSection[];
  /** Sections with Shopify sync conflicts — conflict tone. */
  conflictSections?: ReadonlySet<ProductEditorSection> | readonly ProductEditorSection[];
  /** Inside the locale workspace shell — no nested card radii. */
  embedded?: boolean;
  /** Header actions for the active section (e.g. locale sync controls). */
  aside?: React.ReactNode;
  /**
   * Active section body (tabpanel fields). Must live here — not as a sibling —
   * so sticky tabs/title share one containing block with the scrollable content.
   */
  children?: ReactNode;
}) {
  const tabs = includeShopify
    ? PRODUCT_EDITOR_TABS
    : PRODUCT_EDITOR_TABS.filter((tab) => tab.id !== "shopify" && tab.id !== "metafields");
  const activeTab = tabs.find((tab) => tab.id === active) ?? tabs[0];
  const [firstTab] = useState(activeTab.id);
  const reduceMotion = useReducedMotion();
  const openTransition = reduceMotion ? TAB_FADE : TAB_OPEN;
  const dirtySet = dirtySections instanceof Set
    ? dirtySections
    : new Set(dirtySections ?? []);
  const conflictSet = conflictSections instanceof Set
    ? conflictSections
    : new Set(conflictSections ?? []);

  const items: AdminSectionTabItem[] = tabs.map((tab) => ({
    id: tab.id,
    label: tab.label,
    stripLabel: tab.stripLabel,
    detail: tab.shortLabel,
    icon: tab.icon,
    group: tab.group,
    dirty: dirtySet.has(tab.id),
    tone: resolveTabTone(tab.id, conflictSet),
  }));

  const visibleGroups = PRODUCT_EDITOR_TAB_GROUPS.filter((group) =>
    items.some((item) => item.group === group.id),
  );

  return (
    <div data-component="ProductEditorTabs">
      <AdminSectionTabs
        items={items}
        groups={visibleGroups}
        active={activeTab.id}
        onChange={(id) => onChange(id as ProductEditorSection)}
        aria-label="Product editor sections"
        embedded={embedded}
        idPrefix="product-editor-tab"
      >
        <header
          aria-live="polite"
          className={
            embedded
              ? "adm-product-section-header border-b"
              : "adm-band flex flex-wrap items-center justify-between gap-3 border-b"
          }
          style={{ borderColor: "color-mix(in srgb, var(--adm-cool) 18%, var(--adm-border))" }}
        >
          <div className="flex min-w-0 items-center gap-1">
            <motion.h2
              key={activeTab.id}
              className="min-w-0 text-xl font-semibold tracking-[-0.02em] text-[var(--adm-ink)]"
              initial={activeTab.id !== firstTab ? { opacity: 0, y: reduceMotion ? 0 : 6 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={openTransition}
            >
              {activeTab.title}
            </motion.h2>
            <AdminHelp label={`About ${activeTab.label}`}>{activeTab.description}</AdminHelp>
          </div>
          {aside != null ? (
            <div className="flex shrink-0 items-center justify-end gap-1.5">{aside}</div>
          ) : null}
        </header>

        {/*
          Do not key this wrapper by section. ProductFormFields (and siblings)
          must stay mounted across tab changes so controlled create/edit drafts
          survive — a section key remounts children and wipes unsaved values
          (and flashes opacity:0 over the whole panel in tests).
        */}
        <div>
          {children}
        </div>
      </AdminSectionTabs>
    </div>
  );
}
