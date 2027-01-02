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
  MAX_FOOTER_LINK_ITEMS,
  createFooterLinkItemId,
  type FooterLinkColumn,
  type FooterLinkItem,
} from "@/lib/content/footer-links-fields";

type FooterLinkColumnEditorProps = {
  columnId: "service" | "legal" | "socials";
  title: string;
  description: string;
  listLabel: string;
  initial: FooterLinkColumn;
  activeLocale: string;
  labelPlaceholders: Record<string, string>;
  defaultLabelKeys: Record<string, string>;
  locales: Array<{ code: string }>;
  /** Hidden form field name for the JSON payload. */
  fieldName: string;
  minItems?: number;
  hrefPlaceholder?: string;
  allowExternalHint?: boolean;
  /** Inside a tab well — no second card around the fields. */
  embedded?: boolean;
};

/**
 * Ordered label + path list for one footer column — same interaction model as Header main links.
 */
export function FooterLinkColumnEditor({
  columnId,
  title,
  description,
  listLabel,
  initial,
  activeLocale,
  labelPlaceholders,
  defaultLabelKeys,
  locales,
  fieldName,
  minItems = 0,
  hrefPlaceholder = "/care",
  allowExternalHint = false,
  embedded = false,
}: FooterLinkColumnEditorProps) {
  const [items, setItems] = useState<FooterLinkItem[]>(() => initial.items.map((item) => ({ ...item })));
  const [labels, setLabels] = useState<Record<string, Record<string, string>>>(() => {
    const next: Record<string, Record<string, string>> = {};
    for (const locale of locales) {
      next[locale.code] = { ...(initial.labels[locale.code] ?? {}) };
    }
    for (const [locale, localeLabels] of Object.entries(initial.labels)) {
      next[locale] ??= { ...localeLabels };
    }
    return next;
  });

  const payload: FooterLinkColumn = { items, labels };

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

  function createItem(): FooterLinkItem {
    return { id: createFooterLinkItemId(columnId), href: "" };
  }

  return (
    <section id={`copy-footer-${columnId}`} className={embedded ? "grid gap-4 adm-section-scroll" : "adm-panel grid gap-4 p-5 md:p-6 adm-section-scroll"}>
      <div>
        <p className="adm-section-tag">{title}</p>
        <p className="mt-1 text-xs" style={{ color: "var(--adm-muted)" }}>
          {description}
        </p>
      </div>

      <input type="hidden" name={fieldName} value={JSON.stringify(payload)} readOnly />

      <AdminOrderedList
        label={listLabel}
        help={
          <AdminHelp>
            Add or remove links, drag to reorder. Empty name falls back to the shipped default
            (placeholder) for built-in rows, or to the path/host for custom rows. Path is required
            {allowExternalHint ? "; absolute https:// URLs are allowed for external destinations." : "."}
          </AdminHelp>
        }
        items={items}
        onChange={setItems}
        getKey={(item) => item.id}
        getSummary={(item) => {
          const messageKey = defaultLabelKeys[item.id];
          const placeholder = messageKey
            ? (labelPlaceholders[messageKey] ?? "")
            : item.href || hrefPlaceholder;
          const name = (labels[activeLocale]?.[item.id] ?? "").trim();
          return { title: name || placeholder || hrefPlaceholder, detail: item.href };
        }}
        minItems={minItems}
        maxItems={MAX_FOOTER_LINK_ITEMS}
        createItem={createItem}
        addLabel="Add link"
        getError={(item) => !item.href.trim()}
        renderItem={(item, { index }) => {
          const localeTag = activeLocale.toUpperCase();
          const messageKey = defaultLabelKeys[item.id];
          const placeholder = messageKey
            ? (labelPlaceholders[messageKey] ?? "")
            : item.href || hrefPlaceholder;

          return (
            <div className="grid gap-4 md:grid-cols-2">
              <AdminTextField
                label={`Name (${localeTag})`}
                value={labels[activeLocale]?.[item.id] ?? ""}
                onChange={(event) => updateLabel(item.id, event.target.value)}
                placeholder={placeholder || hrefPlaceholder}
                clearable
              />
              <AdminHrefField
                label="Path"
                help={
                  <AdminHelp>
                    Shared across languages — locale-free (`/shop`). `/pt/shop` is accepted and normalized
                    {allowExternalHint ? ". External https:// URLs are fine for legal/social destinations." : "."}
                  </AdminHelp>
                }
                name={`${fieldName}Href-${item.id}`}
                locale={activeLocale}
                value={item.href}
                onValueChange={(href) => updateHref(index, href)}
                placeholder={hrefPlaceholder}
              />
            </div>
          );
        }}
      />
    </section>
  );
}
