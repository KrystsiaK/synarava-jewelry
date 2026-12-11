import { describe, expect, it } from "vitest";

import en from "@/messages/en.json";
import es from "@/messages/es.json";
import fr from "@/messages/fr.json";
import itMessages from "@/messages/it.json";
import { flattenMessages } from "@/lib/i18n/utils";

const TARGETS = { es, it: itMessages, fr } as const;

const PLACEHOLDER_RE = /\{[a-zA-Z_][a-zA-Z0-9_]*\}/g;

function placeholders(value: string): string[] {
  return [...value.matchAll(PLACEHOLDER_RE)].map((match) => match[0]).sort();
}

describe("es/it/fr message catalogs", () => {
  const enFlat = flattenMessages(en as Record<string, unknown>);
  const enKeys = Object.keys(enFlat).sort();

  for (const [locale, catalog] of Object.entries(TARGETS)) {
    it(`keeps ${locale} keys identical to en`, () => {
      const flat = flattenMessages(catalog as Record<string, unknown>);
      expect(Object.keys(flat).sort()).toEqual(enKeys);
    });

    it(`keeps ${locale} values non-blank`, () => {
      const flat = flattenMessages(catalog as Record<string, unknown>);
      for (const key of enKeys) {
        expect(flat[key]?.trim().length, key).toBeGreaterThan(0);
      }
    });

    it(`preserves ${locale} ICU placeholders`, () => {
      const flat = flattenMessages(catalog as Record<string, unknown>);
      for (const key of enKeys) {
        expect(placeholders(flat[key] ?? ""), key).toEqual(placeholders(enFlat[key] ?? ""));
      }
    });
  }
});
