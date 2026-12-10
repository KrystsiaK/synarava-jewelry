import { z } from "zod";

import { AI_FIELDS } from "@/lib/ai/product-content/contract";
import { BOOTSTRAP_LOCALES } from "@/lib/i18n/locales";

/** String properties for every AI field except EN title (never generated). */
function localeProperties(includeTitle: boolean): Record<string, { type: "string" }> {
  const properties: Record<string, { type: "string" }> = {};
  for (const key of AI_FIELDS) {
    if (!includeTitle && key === "title") continue;
    properties[key] = { type: "string" };
  }
  return properties;
}

/** JSON Schema for structured product-content output for the requested locales. */
export function buildProductContentResponseSchema(locales: readonly string[]) {
  const properties: Record<string, unknown> = {};
  for (const code of locales) {
    const normalized = code.trim().toLowerCase();
    if (!normalized) continue;
    properties[normalized] = {
      type: "object",
      additionalProperties: false,
      properties: localeProperties(normalized !== "en"),
    };
  }
  return {
    type: "object",
    additionalProperties: false,
    required: ["locales"],
    properties: {
      locales: {
        type: "object",
        additionalProperties: false,
        properties,
      },
    },
  } as const;
}

/**
 * Default schema for tests / callers that still import a constant.
 * Prefer `buildProductContentResponseSchema(locales)` in generate.
 */
export const PRODUCT_CONTENT_RESPONSE_SCHEMA = buildProductContentResponseSchema(
  BOOTSTRAP_LOCALES.map((locale) => locale.code),
);

const localeFieldShape = Object.fromEntries(AI_FIELDS.map((key) => [key, z.string().optional()]));

const localeFieldsSchema = z.object(localeFieldShape).strict();

/** Zod mirror — any registry locale code may appear under `locales`. */
export const productContentLocalesSchema = z
  .object({
    locales: z.record(z.string(), localeFieldsSchema.optional()),
  })
  .strict();

/** @deprecated Use productContentLocalesSchema */
export const geminiLocalesSchema = productContentLocalesSchema;
