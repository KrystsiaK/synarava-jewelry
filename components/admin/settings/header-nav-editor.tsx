"use client";
/* eslint-disable no-restricted-syntax -- legacy admin form still uses raw/hidden inputs; migrate to synarava-cms in a dedicated PR */

import { useState } from "react";

import {
  AdminHelp,
  AdminHrefField,
  AdminOrderedList,
  AdminTextField,
} from "@/components/synarava-cms";
import {
  createHeaderNavItemId,
  MAX_HEADER_NAV_ITEMS,
  MIN_HEADER_NAV_ITEMS,
  type HeaderNavData,
  type HeaderNavItem,
} from "@/lib/content/header-nav-fields";

type HeaderNavEditorProps = {
  initial: HeaderNavData;
  activeLocale: string;
  /** Shipped message fallbacks for placeholders (flattened `nav.*` keys). */
  labelPlaceholders: Record<string, string>;
  locales: Array<{ code: string }>;
  /** Inside a tab well — no second card around the fields. */
  embedded?: boolean;
};

/**
 * Dynamic header main links — label (per locale) + path (shared) with add/remove/reorder.
 * Submits as JSON via a hidden `headerNav` field so the parent form can save in one action.
 */
export function HeaderNavEditor({
  initial,
  activeLocale,
  labelPlaceholders,
  locales,
  embedded = false,
}: HeaderNavEditorProps) {
  const [items, setItems] = useState<HeaderNavItem[]>(() => initial.items.map((item) => ({ ...item })));
  const [labels, setLabels] = useState<Record<string, Record<string, string>>>(() => {
    const next: Record<string, Record<string, string>> = {};
    for (const locale of locales) {
      next[locale.code] = { ...(initial.labels[locale.code] ?? {}) };
    }
    // Keep any locales present in the saved payload even if not currently registered.
    for (const [locale, localeLabels] of Object.entries(initial.labels)) {
      next[locale] ??= { ...localeLabels };
    }
    return next;
  });

  const payload: HeaderNavData = { items, labels };

  function updateHref(index: number, href: string) {
    setItems((current) => current.map((item, slot) => (slot === index ? { ...item, href } : item)));
  }

  function updateLabel(itemId: string, value: string) {
    setLabels((current) => ({
      ...current,
      [activeLocale]: {
        ...(current[activeLocale] ?? {}),
        [itemId]: value,
      },
    }));
  }

  function createItem(): HeaderNavItem {
    return { id: createHeaderNavItemId(), href: "" };
  }

  return (
    <section id="copy-header-main" className={embedded ? "grid gap-4 adm-section-scroll" : "adm-panel grid gap-4 p-5 md:p-6 adm-section-scroll"}>
      <div>
        <p className="adm-section-tag">Header — main links</p>
        <p className="mt-1 text-xs" style={{ color: "var(--adm-muted)" }}>
          Primary navigation. Name is per locale; path is shared and uses the storefront path autocomplete.
        </p>
      </div>

      <input type="hidden" name="headerNav" value={JSON.stringify(payload)} readOnly />

      <AdminOrderedList
        label="Main links"
        help={
          <AdminHelp>
            Add or remove links, drag to reorder. Empty name falls back to the shipped default
            (shown as placeholder) for the built-in Home / Shop / Collections / About rows, or to the
            path for custom rows. Path is required.
          </AdminHelp>
        }
        items={items}
        onChange={setItems}
        getKey={(item) => item.id}
        getSummary={(item) => {
          const placeholderKey =
            item.id === "home"
              ? "nav.home"
              : item.id === "shop"
                ? "nav.shop"
                : item.id === "collections"
                  ? "nav.collections"
                  : item.id === "about"
                    ? "nav.about"
                    : "";
          const placeholder = placeholderKey
            ? (labelPlaceholders[placeholderKey] ?? labelPlaceholders[`nav.${item.id}`] ?? "")
            : item.href || "/…";
          const name = (labels[activeLocale]?.[item.id] ?? "").trim();
          return { title: name || placeholder, detail: item.href };
        }}
        minItems={MIN_HEADER_NAV_ITEMS}
        maxItems={MAX_HEADER_NAV_ITEMS}
        createItem={createItem}
        addLabel="Add link"
        getError={(item) => !item.href.trim()}
        renderItem={(item, { index }) => {
          const localeTag = activeLocale.toUpperCase();
          const placeholderKey =
            item.id === "home"
              ? "nav.home"
              : item.id === "shop"
                ? "nav.shop"
                : item.id === "collections"
                  ? "nav.collections"
                  : item.id === "about"
                    ? "nav.about"
                    : "";
          const placeholder = placeholderKey
            ? (labelPlaceholders[placeholderKey] ?? labelPlaceholders[`nav.${item.id}`] ?? "")
            : item.href || "/…";

          return (
            <div className="grid gap-4 md:grid-cols-2">
              <AdminTextField
                label={`Name (${localeTag})`}
                value={labels[activeLocale]?.[item.id] ?? ""}
                onChange={(event) => updateLabel(item.id, event.target.value)}
                placeholder={placeholder}
                clearable
              />
              <AdminHrefField
                label="Path"
                help={
                  <AdminHelp>
                    Shared across languages — locale-free (`/shop`). `/pt/shop` is accepted and normalized; the
                    storefront prefixes the active language.
                  </AdminHelp>
                }
                name={`headerNavHref-${item.id}`}
                locale={activeLocale}
                value={item.href}
                onValueChange={(href) => updateHref(index, href)}
                placeholder="/shop"
              />
            </div>
          );
        }}
      />
    </section>
  );
}
