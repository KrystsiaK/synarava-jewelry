import "server-only";

/**
 * Bulk "translate missing fields" for Products / Collections / Pages.
 * Fills empty locale fields only — never overwrites filled copy, never writes
 * localizedHandle. Progress is resumable via SiteSetting job state.
 */

export type BulkTranslateEntityType = "PRODUCT" | "COLLECTION" | "PAGE";

export type BulkTranslateJobState = {
  entityType: BulkTranslateEntityType;
  targetLocale: string;
  /** Last successfully processed entity id (exclusive cursor for resume). */
  cursor: string | null;
  processed: number;
  succeeded: number;
  skipped: number;
  failed: { id: string; error: string }[];
  status: "running" | "done" | "budget_exhausted";
  updatedAt: string;
};

export const BULK_TRANSLATE_BATCH_SIZE = 5;

/** Second tick within this window for a running job is a no-op (no AI). */
export const BULK_TRANSLATE_STALE_MS = 2 * 60 * 1000;

/**
 * True when a job is actively running and was updated recently enough that a
 * concurrent tick should return the current state without calling the model.
 */
export function isBulkTranslateJobLocked(
  job: BulkTranslateJobState,
  nowMs: number = Date.now(),
): boolean {
  if (job.status !== "running") return false;
  const updated = Date.parse(job.updatedAt);
  if (!Number.isFinite(updated)) return false;
  return nowMs - updated < BULK_TRANSLATE_STALE_MS;
}

export function bulkTranslateJobKey(
  entityType: BulkTranslateEntityType,
  targetLocale: string,
): string {
  return `ai.bulkTranslate.${entityType}.${targetLocale.trim().toLowerCase()}`;
}

export function emptyBulkTranslateJob(
  entityType: BulkTranslateEntityType,
  targetLocale: string,
): BulkTranslateJobState {
  return {
    entityType,
    targetLocale: targetLocale.trim().toLowerCase(),
    cursor: null,
    processed: 0,
    succeeded: 0,
    skipped: 0,
    failed: [],
    status: "running",
    updatedAt: new Date().toISOString(),
  };
}

export function parseBulkTranslateJob(value: unknown): BulkTranslateJobState | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (
    row.entityType !== "PRODUCT"
    && row.entityType !== "COLLECTION"
    && row.entityType !== "PAGE"
  ) {
    return null;
  }
  if (typeof row.targetLocale !== "string" || !row.targetLocale.trim()) return null;
  return {
    entityType: row.entityType,
    targetLocale: row.targetLocale.trim().toLowerCase(),
    cursor: typeof row.cursor === "string" ? row.cursor : null,
    processed: typeof row.processed === "number" ? row.processed : 0,
    succeeded: typeof row.succeeded === "number" ? row.succeeded : 0,
    skipped: typeof row.skipped === "number" ? row.skipped : 0,
    failed: Array.isArray(row.failed)
      ? row.failed
          .filter(
            (item): item is { id: string; error: string } =>
              !!item
              && typeof item === "object"
              && typeof (item as { id?: unknown }).id === "string"
              && typeof (item as { error?: unknown }).error === "string",
          )
          .map((item) => ({ id: item.id, error: item.error }))
      : [],
    status:
      row.status === "done" || row.status === "budget_exhausted" || row.status === "running"
        ? row.status
        : "running",
    updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : new Date().toISOString(),
  };
}

/** True when a stored field already has editor content (whitespace-only = empty). */
export function isFilledText(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * Merge proposed translations into existing locale fields.
 * Never overwrites a filled existing value. Skips localizedHandle always.
 */
export function mergeMissingLocaleFields<T extends Record<string, unknown>>(
  existing: T | null | undefined,
  proposed: Partial<T>,
  options?: { skipKeys?: readonly string[] },
): { next: T; wroteKeys: string[]; skippedKeys: string[] } {
  const skip = new Set(options?.skipKeys ?? ["localizedHandle"]);
  const base = { ...(existing ?? ({} as T)) } as T;
  const wroteKeys: string[] = [];
  const skippedKeys: string[] = [];

  for (const [key, value] of Object.entries(proposed)) {
    if (skip.has(key)) {
      skippedKeys.push(key);
      continue;
    }
    if (typeof value !== "string") continue;
    const current = (base as Record<string, unknown>)[key];
    if (isFilledText(current)) {
      skippedKeys.push(key);
      continue;
    }
    if (!value.trim()) {
      skippedKeys.push(key);
      continue;
    }
    (base as Record<string, unknown>)[key] = value;
    wroteKeys.push(key);
  }

  return { next: base, wroteKeys, skippedKeys };
}

/** Keys that still need translation (empty on target, non-empty on source). */
export function missingLocaleFieldKeys(
  source: Record<string, unknown>,
  target: Record<string, unknown> | null | undefined,
  keys: readonly string[],
): string[] {
  return keys.filter((key) => {
    if (key === "localizedHandle") return false;
    if (!isFilledText(source[key])) return false;
    return !isFilledText(target?.[key]);
  });
}
