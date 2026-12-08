/**
 * Shared types, constants, and pure helpers for ConflictResolver.
 * Logic lives in conflict-resolver-hook; presentation in views/*.
 */

import type { CatalogConflictDirection, CatalogConflictField } from "@/lib/shopify/catalog-conflict";
import { isScopedProductCommerceFieldLabel } from "@/lib/shopify/catalog-conflict-policy";

export const CONFLICT_DIRECTIONS = {
  SHOPIFY_TO_SYNARAVA: "SHOPIFY_TO_SYNARAVA",
  SYNARAVA_TO_SHOPIFY: "SYNARAVA_TO_SHOPIFY",
} as const satisfies Record<CatalogConflictDirection, CatalogConflictDirection>;

export const CONFLICT_DIRECTION_COPY: Record<
  CatalogConflictDirection,
  { short: string; choose: string; full: string }
> = {
  [CONFLICT_DIRECTIONS.SHOPIFY_TO_SYNARAVA]: {
    short: "Take Shopify",
    choose: "Take Shopify",
    full: "Take Shopify’s value into Synarava",
  },
  [CONFLICT_DIRECTIONS.SYNARAVA_TO_SHOPIFY]: {
    short: "Keep ours",
    choose: "Keep ours",
    full: "Keep our Synarava value and send it to Shopify",
  },
};

/** User-facing chrome copy owned by the ONE conflict UI (not under views/). */
export const CONFLICT_UI_COPY = {
  takeShopifyForAll: "Take Shopify for all",
  keepOursForAll: "Keep ours for all",
  clearAckPresenceDelete:
    "I understand Take Shopify removes these items from Synarava (linked products stay).",
  clearAckEmptyValues:
    "I understand some chosen values are empty and will clear what is stored on the other side.",
} as const;

export type ConflictEntitySummary = {
  id: string;
  name: string;
  detail?: string | null;
};

export type ConflictRowModel = {
  entityId: string;
  field: CatalogConflictField;
};

export type ConflictPreviewEntry = {
  entityId: string;
  field: CatalogConflictField;
  direction: CatalogConflictDirection;
  willClearNonEmptyValue: boolean;
  impactNote?: string | null;
  /** True when confirm will run whole-record pull/push for this entity (blocked commerce). */
  wholeRecord?: boolean;
};

export type ConflictPreviewModel = {
  entries: ConflictPreviewEntry[];
  excluded: Array<{ entityId: string; fieldKey: string; label: string; reason: string }>;
  truncated?: boolean;
};

export type ConflictApplyEntry = {
  entityId: string;
  fieldKey: string;
  direction: CatalogConflictDirection;
  expectedLocalFingerprint: string;
  expectedShopifyFingerprint: string;
};

export type ConflictApplyOutcome = {
  appliedCount: number;
  failedCount: number;
  results: Array<{ entityId: string; ok: boolean; message?: string | null }>;
};

/** Confirm-cycle progress reported to the view (no invented percentages). */
export type ConflictApplyProgress = {
  done: number;
  total: number;
  currentEntityTitle: string | null;
  failedCount: number;
  status: "idle" | "applying" | "done" | "error";
};

/**
 * Steps = one field-level batch (if any) + one step per whole-record entry.
 * Matches the confirm() loop in useConflictResolver.
 */
export function countConflictApplySteps(
  entries: ReadonlyArray<Pick<ConflictPreviewEntry, "wholeRecord">>,
): number {
  const hasFieldLevel = entries.some((entry) => !entry.wholeRecord);
  const wholeCount = entries.filter((entry) => entry.wholeRecord).length;
  return (hasFieldLevel ? 1 : 0) + wholeCount;
}

/**
 * Format publications conflict values as channel names
 * ("GraphiQL App · Facebook & Instagram") instead of raw JSON.
 */
export function formatPublicationsDisplay(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "—" || trimmed.startsWith("— ")) return raw;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    const names = extractPublicationNames(parsed);
    if (names.length > 0) return names.join(" · ");
  } catch {
    // not JSON — keep as-is
  }
  return raw;
}

function extractPublicationNames(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const names: string[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const publication = record.publication;
    if (publication && typeof publication === "object") {
      const name = (publication as { name?: unknown }).name;
      if (typeof name === "string" && name.trim()) {
        names.push(name.trim());
        continue;
      }
    }
    if (typeof record.name === "string" && record.name.trim()) {
      names.push(record.name.trim());
    }
  }
  return names;
}

export type ConflictResolverAdapter = {
  entityNoun: string;
  entityNounPlural: string;
  ariaLabel: string;
  /**
   * When true, blocked commerce rows are selectable and confirm uses
   * `applyWholeRecord` (product pull/push). Collections omit this.
   */
  supportsWholeRecord?: boolean;
  /** Load live field conflicts for one entity (filtered by the caller’s view scope). */
  loadEntityFields: (entityId: string) => Promise<{ fields: CatalogConflictField[]; error?: string }>;
  /** Preview field-level MANUAL selections — existing server preview, unchanged. */
  previewSelections: (
    selections: Array<{ entityId: string; fieldKey: string; direction: CatalogConflictDirection }>,
  ) => Promise<{ preview: ConflictPreviewModel | null; error?: string }>;
  /** Write field-level previewed entries — existing server apply, unchanged. */
  applySelections: (args: {
    acknowledgeClears: boolean;
    entries: ConflictApplyEntry[];
  }) => Promise<{
    outcome: ConflictApplyOutcome | null;
    success?: string;
    error?: string;
    warning?: string;
  }>;
  /** Whole-record pull (Take Shopify) / push (Keep ours) for blocked commerce. */
  applyWholeRecord?: (
    entityId: string,
    direction: CatalogConflictDirection,
    expectedFingerprints?: Array<{
      fieldKey: string;
      expectedLocalFingerprint: string;
      expectedShopifyFingerprint: string;
    }>,
  ) => Promise<{ ok: boolean; success?: string; error?: string }>;
};

export const MAX_LOAD_ENTITIES = 50;

/**
 * Commerce fields with no scoped writer — resolved only via whole-record pull/push.
 * Scoped leaves (e.g. Variant SKU with a PENDING stub) keep field-by-field apply;
 * `blockedReason` there only narrows `allowedDirections` and shows copy.
 */
export function isWholeRecordField(field: CatalogConflictField): boolean {
  if (field.origin !== "COMMERCE" || !field.blockedReason) return false;
  // Whole-record is product-only; use product (+ media) scoped labels — not the
  // product∪collection union (Description / SEO stay whole-record on products).
  if (isScopedProductCommerceFieldLabel(field.label)) return false;
  return true;
}

export function pluralFields(count: number, singular: string, pluralWord: string) {
  return `${count} ${count === 1 ? singular : pluralWord}`;
}

export function selectionKey(entityId: string, fieldKey: string) {
  return `${entityId}::${fieldKey}`;
}

export function isLocaleScope(field: CatalogConflictField): field is CatalogConflictField & {
  scope: Extract<CatalogConflictField["scope"], { kind: "LOCALE" }>;
} {
  return field.scope.kind === "LOCALE";
}

export function orderedConflictFields(fields: CatalogConflictField[]) {
  return fields.toSorted((left, right) => {
    const leftShared = !isLocaleScope(left);
    const rightShared = !isLocaleScope(right);
    if (leftShared !== rightShared) return leftShared ? -1 : 1;
    if (isLocaleScope(left) && isLocaleScope(right)) {
      return left.scope.code.localeCompare(right.scope.code) || left.label.localeCompare(right.label);
    }
    return left.label.localeCompare(right.label);
  });
}

export function effectiveDirections(
  field: CatalogConflictField,
  supportsWholeRecord: boolean,
): CatalogConflictDirection[] {
  if (supportsWholeRecord && isWholeRecordField(field)) {
    const wholeRecordDirections = [
      CONFLICT_DIRECTIONS.SHOPIFY_TO_SYNARAVA,
      CONFLICT_DIRECTIONS.SYNARAVA_TO_SHOPIFY,
    ] as const;
    // Non-empty allowedDirections narrows whole-record (e.g. multi-variant: Take Shopify only).
    if (field.allowedDirections.length > 0) {
      return wholeRecordDirections.filter((direction) => field.allowedDirections.includes(direction));
    }
    return [...wholeRecordDirections];
  }
  // Field-by-field: allowedDirections is authoritative (blockedReason is copy only).
  return field.allowedDirections;
}

export function isSelectableField(field: CatalogConflictField, supportsWholeRecord: boolean): boolean {
  return effectiveDirections(field, supportsWholeRecord).length > 0;
}

export function displaySideValue(field: CatalogConflictField, side: "shopify" | "synarava"): string {
  const raw = side === "shopify" ? field.shopifyValue : field.synaravaValue;
  if (field.origin === "PRESENCE") {
    const missing =
      !raw
      || raw === "—"
      || raw.startsWith("— ");
    if (missing) {
      return side === "shopify" ? "Not in Shopify" : "Not in Synarava";
    }
  }
  return raw || "— empty —";
}

/** Glass view: publications as channel names; other fields via displaySideValue. */
export function displayGlassSideValue(
  field: CatalogConflictField,
  side: "shopify" | "synarava",
): string {
  const base = displaySideValue(field, side);
  if (
    field.label === "Publications"
    || field.contractKey === "publications"
    || field.fieldKey.includes("publications")
  ) {
    return formatPublicationsDisplay(base);
  }
  return base;
}

export type ConflictResolverProps = {
  open: boolean;
  onClose: () => void;
  adapter: ConflictResolverAdapter;
  /** Entity ids with conflicts in the current view (order preserved for focus). */
  entityIds: string[];
  entities: ConflictEntitySummary[];
  focusedEntityId: string | null;
  formBlocked?: boolean;
  onToast: (message: string, tone: "success" | "error" | "info") => void;
  onApplied?: (info: { entityIds: string[]; appliedCount: number }) => void;
};
