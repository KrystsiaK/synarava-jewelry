"use client";

/**
 * Headless ConflictResolver: selections, preview, confirm/apply cycle, toasts, guards.
 * Views consume the returned model + actions only.
 */

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";

import { enableLanguageInShopifyAction } from "@/app/admin/actions/languages";
import { useAdminShopifyCheckRunning } from "@/components/admin/translations/admin-shopify-check-context";
import {
  CONFLICT_DIRECTIONS,
  MAX_LOAD_ENTITIES,
  countConflictApplySteps,
  effectiveDirections,
  isSelectableField,
  isWholeRecordField,
  orderedConflictFields,
  pluralFields,
  selectionKey,
  type ConflictApplyOutcome,
  type ConflictApplyProgress,
  type ConflictEntitySummary,
  type ConflictPreviewEntry,
  type ConflictPreviewModel,
  type ConflictResolverAdapter,
  type ConflictResolverProps,
  type ConflictRowModel,
} from "@/components/synarava-cms/conflict-resolver-shared";
import type { CatalogConflictDirection, CatalogConflictField } from "@/lib/shopify/catalog-conflict";

export type ConflictResolverEntityGroup = {
  entityId: string;
  entity: ConflictEntitySummary | undefined;
  fields: CatalogConflictField[];
};

export type ConflictResolverModel = {
  adapter: ConflictResolverAdapter;
  entityIds: string[];
  focusedEntityId: string | null;
  loadIds: string[];
  entitiesById: Map<string, ConflictEntitySummary>;
  grouped: ConflictResolverEntityGroup[];
  allRows: ConflictRowModel[];
  selectableRows: ConflictRowModel[];
  selections: Record<string, CatalogConflictDirection>;
  selectedCount: number;
  preview: ConflictPreviewModel | null;
  resultMessage: string | null;
  loading: boolean;
  previewLoading: boolean;
  applying: boolean;
  checkRunning: boolean;
  busy: boolean;
  supportsWholeRecord: boolean;
  truncatedLoad: boolean;
  titleText: string;
  focusedRef: RefObject<HTMLElement | null>;
  /** Confirm-cycle step report for the view (null when idle). */
  progress: ConflictApplyProgress | null;
};

export type ConflictResolverActions = {
  closeAll: () => void;
  closePreview: () => void;
  toggleSelection: (
    entityId: string,
    field: CatalogConflictField,
    direction: CatalogConflictDirection,
  ) => void;
  selectAll: (direction: CatalogConflictDirection) => void;
  runApplyPreview: () => void;
  confirm: (acknowledgeClears: boolean) => void;
  enableLanguageInShopify: (localeCode: string) => void;
  selectionKeyFor: (entityId: string, fieldKey: string) => string;
};

export type UseConflictResolverResult = {
  model: ConflictResolverModel;
  actions: ConflictResolverActions;
};

export function useConflictResolverLoadIds(
  entityIds: string[],
  focusedEntityId: string | null,
): string[] {
  return useMemo(() => {
    const ordered = [...entityIds];
    if (focusedEntityId) {
      ordered.sort((a, b) => {
        if (a === focusedEntityId) return -1;
        if (b === focusedEntityId) return 1;
        return 0;
      });
    }
    return ordered.slice(0, MAX_LOAD_ENTITIES);
  }, [entityIds, focusedEntityId]);
}

export function useConflictResolver(
  props: ConflictResolverProps & { loadIds: string[] },
): UseConflictResolverResult {
  const {
    onClose,
    adapter,
    entityIds,
    entities,
    focusedEntityId,
    formBlocked = false,
    onToast,
    onApplied,
    loadIds,
  } = props;

  // null = still loading; {} = loaded empty. Remount resets this without an effect.
  const [rowsByEntity, setRowsByEntity] = useState<Record<string, CatalogConflictField[]> | null>(
    () => (loadIds.length === 0 ? {} : null),
  );
  const [previewLoading, setPreviewLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [selections, setSelections] = useState<Record<string, CatalogConflictDirection>>({});
  const [preview, setPreview] = useState<ConflictPreviewModel | null>(null);
  const [resultMessage, setResultMessage] = useState<string | null>(null);
  const [progress, setProgress] = useState<ConflictApplyProgress | null>(null);
  const focusedRef = useRef<HTMLElement>(null);
  const checkRunning = useAdminShopifyCheckRunning();
  const supportsWholeRecord = Boolean(adapter.supportsWholeRecord && adapter.applyWholeRecord);
  const entitiesById = useMemo(
    () => new Map(entities.map((entity) => [entity.id, entity])),
    [entities],
  );
  const loading = rowsByEntity === null;
  const loadedRows = useMemo(
    () => rowsByEntity ?? {},
    [rowsByEntity],
  );

  const allRows = useMemo(() => {
    const rows: ConflictRowModel[] = [];
    for (const entityId of loadIds) {
      const fields = orderedConflictFields(loadedRows[entityId] ?? []);
      for (const field of fields) rows.push({ entityId, field });
    }
    return rows;
  }, [loadIds, loadedRows]);

  const selectableRows = useMemo(
    () => allRows.filter((row) => isSelectableField(row.field, supportsWholeRecord)),
    [allRows, supportsWholeRecord],
  );
  const selectedCount = Object.keys(selections).length;
  // Selection/Apply pause on load, preview, or catalog check. Close/Esc only while writing.
  const busy = applying || loading || previewLoading || checkRunning;

  useEffect(() => {
    if (loadIds.length === 0) return;
    let cancelled = false;
    void Promise.all(
      loadIds.map(async (entityId) => {
        const result = await adapter.loadEntityFields(entityId);
        return { entityId, result };
      }),
    )
      .then((results) => {
        if (cancelled) return;
        const next: Record<string, CatalogConflictField[]> = {};
        for (const { entityId, result } of results) {
          if (result.error) onToast(result.error, "error");
          next[entityId] = result.fields;
        }
        setRowsByEntity(next);
      })
      .catch((error) => {
        if (!cancelled) {
          onToast(error instanceof Error ? error.message : "Could not load conflicts.", "error");
          setRowsByEntity({});
        }
      });
    return () => {
      cancelled = true;
    };
    // Session remounts when loadIds change; adapter identity is stable from parent wrappers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadIds.join("|")]);

  useEffect(() => {
    if (!focusedEntityId || loading) return;
    const frame = requestAnimationFrame(() => focusedRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [focusedEntityId, loading]);

  function guardFormBlocked() {
    if (!formBlocked) return false;
    onToast("Save your product changes before resolving conflicts.", "info");
    return true;
  }

  function toggleSelection(entityId: string, field: CatalogConflictField, direction: CatalogConflictDirection) {
    if (busy) return;
    const directions = effectiveDirections(field, supportsWholeRecord);
    if (!directions.includes(direction)) return;
    const key = selectionKey(entityId, field.fieldKey);
    setSelections((current) => {
      if (current[key] === direction) {
        const next = { ...current };
        delete next[key];
        return next;
      }
      return { ...current, [key]: direction };
    });
  }

  function selectAll(direction: CatalogConflictDirection) {
    if (busy) return;
    setSelections((current) => {
      const next = { ...current };
      for (const row of selectableRows) {
        if (!effectiveDirections(row.field, supportsWholeRecord).includes(direction)) continue;
        next[selectionKey(row.entityId, row.field.fieldKey)] = direction;
      }
      return next;
    });
  }

  function closeAll() {
    if (applying) return;
    setPreview(null);
    setSelections({});
    setResultMessage(null);
    setProgress(null);
    onClose();
  }

  function closePreview() {
    if (applying) return;
    setPreview(null);
    setResultMessage(null);
    setProgress(null);
  }

  function runApplyPreview() {
    if (busy || selectedCount === 0 || guardFormBlocked()) return;
    const picked = Object.entries(selections).map(([key, direction]) => {
      const sep = key.indexOf("::");
      return {
        entityId: key.slice(0, sep),
        fieldKey: key.slice(sep + 2),
        direction,
      };
    });
    const fieldLevel = picked.filter((item) => {
      const field = (loadedRows[item.entityId] ?? []).find((candidate) => candidate.fieldKey === item.fieldKey);
      return field && !isWholeRecordField(field);
    });
    const wholeRecordPicks = picked.filter((item) => {
      const field = (loadedRows[item.entityId] ?? []).find((candidate) => candidate.fieldKey === item.fieldKey);
      return field && isWholeRecordField(field);
    });
    if (wholeRecordPicks.length > 0 && !supportsWholeRecord) {
      onToast(
        "These commerce fields need a whole-item sync path that is not available for this entity type.",
        "error",
      );
      return;
    }
    setResultMessage(null);
    setPreviewLoading(true);
    void (async () => {
      try {
        let fieldPreview: ConflictPreviewModel = { entries: [], excluded: [], truncated: false };
        if (fieldLevel.length > 0) {
          const result = await adapter.previewSelections(fieldLevel);
          if (result.error) {
            onToast(result.error, "error");
            return;
          }
          if (result.preview) fieldPreview = result.preview;
        }
        const wholeRecordEntries: ConflictPreviewEntry[] = [];
        for (const pick of wholeRecordPicks) {
          const field = (loadedRows[pick.entityId] ?? []).find(
            (candidate) => candidate.fieldKey === pick.fieldKey,
          );
          if (!field) continue;
          wholeRecordEntries.push({
            entityId: pick.entityId,
            field,
            direction: pick.direction,
            willClearNonEmptyValue: false,
            impactNote: pick.direction === CONFLICT_DIRECTIONS.SHOPIFY_TO_SYNARAVA
              ? "Whole-item sync: Take Shopify pulls the entire commerce record into Synarava (including these fields)."
              : "Whole-item sync: Keep ours pushes the entire Synarava commerce record to Shopify (including these fields).",
            wholeRecord: true,
          });
        }
        setPreview({
          truncated: fieldPreview.truncated,
          excluded: fieldPreview.excluded,
          entries: [...fieldPreview.entries, ...wholeRecordEntries],
        });
      } finally {
        setPreviewLoading(false);
      }
    })();
  }

  function confirm(acknowledgeClears: boolean) {
    if (!preview || applying || guardFormBlocked()) return;
    const submitted = preview;
    setResultMessage(null);
    setApplying(true);
    void (async () => {
      let appliedCount = 0;
      let failedCount = 0;
      const results: ConflictApplyOutcome["results"] = [];
      const successNotes: string[] = [];
      const fieldEntries = submitted.entries.filter((entry) => !entry.wholeRecord);
      const wholeEntries = submitted.entries.filter((entry) => entry.wholeRecord);
      const total = countConflictApplySteps(submitted.entries);
      let done = 0;
      const titleFor = (entityId: string) => entitiesById.get(entityId)?.name ?? entityId;
      const firstTitle = fieldEntries[0]
        ? titleFor(fieldEntries[0].entityId)
        : wholeEntries[0]
          ? titleFor(wholeEntries[0].entityId)
          : null;
      setProgress({
        done: 0,
        total,
        currentEntityTitle: firstTitle,
        failedCount: 0,
        status: "applying",
      });
      try {
        if (fieldEntries.length > 0) {
          const result = await adapter.applySelections({
            acknowledgeClears,
            entries: fieldEntries.map((entry) => ({
              entityId: entry.entityId,
              fieldKey: entry.field.fieldKey,
              direction: entry.direction,
              expectedLocalFingerprint: entry.field.localFingerprint,
              expectedShopifyFingerprint: entry.field.shopifyFingerprint,
            })),
          });
          if (!result.outcome) {
            const message = result.error ?? "Could not apply the changes.";
            setResultMessage(message);
            onToast(message, "error");
            setProgress({
              done,
              total,
              currentEntityTitle: firstTitle,
              failedCount: 1,
              status: "error",
            });
            return;
          }
          appliedCount += result.outcome.appliedCount;
          failedCount += result.outcome.failedCount;
          results.push(...result.outcome.results);
          if (result.success) successNotes.push(result.success);
          if (result.error) onToast(result.error, result.outcome.appliedCount > 0 ? "info" : "error");
          if (result.warning) onToast(result.warning, "info");
          done += 1;
          setProgress({
            done,
            total,
            currentEntityTitle: wholeEntries[0] ? titleFor(wholeEntries[0].entityId) : firstTitle,
            failedCount,
            status: "applying",
          });
        }

        for (const entry of wholeEntries) {
          setProgress({
            done,
            total,
            currentEntityTitle: titleFor(entry.entityId),
            failedCount,
            status: "applying",
          });
          try {
            // One aggregate leaf → one fingerprint expectation → one whole-record call.
            const whole = await adapter.applyWholeRecord?.(entry.entityId, entry.direction, [{
              fieldKey: entry.field.fieldKey,
              expectedLocalFingerprint: entry.field.localFingerprint,
              expectedShopifyFingerprint: entry.field.shopifyFingerprint,
            }]);
            if (!whole?.ok) {
              failedCount += 1;
              const message = whole?.error ?? "Whole-item sync failed.";
              results.push({ entityId: entry.entityId, ok: false, message });
              onToast(message, "error");
              done += 1;
              setProgress({
                done,
                total,
                currentEntityTitle: titleFor(entry.entityId),
                failedCount,
                status: "applying",
              });
              continue;
            }
            appliedCount += 1;
            results.push({ entityId: entry.entityId, ok: true, message: whole.success });
            if (whole.success) successNotes.push(whole.success);
          } catch (error) {
            // Per-item result: earlier field writes / wholes stay recorded.
            failedCount += 1;
            const message = error instanceof Error ? error.message : "Whole-item sync failed.";
            results.push({ entityId: entry.entityId, ok: false, message });
            onToast(message, "error");
          }
          done += 1;
          setProgress({
            done,
            total,
            currentEntityTitle: titleFor(entry.entityId),
            failedCount,
            status: "applying",
          });
        }

        const outcome: ConflictApplyOutcome = { appliedCount, failedCount, results };
        if (successNotes.length > 0) {
          const message = successNotes[0]!;
          setResultMessage(message);
          onToast(message, failedCount ? "info" : "success");
        } else if (appliedCount === 0 && failedCount > 0) {
          // Show WHY (per-item reasons from the server), not a generic line.
          const reasons = [...new Set(results.filter((item) => !item.ok && item.message).map((item) => item.message!))];
          const message = reasons.length > 0 ? reasons.join(" ") : "Could not apply the changes.";
          setResultMessage(message);
          onToast(message, "error");
        }
        setSelections({});
        setProgress({
          done: total,
          total,
          currentEntityTitle: firstTitle,
          failedCount,
          status: failedCount > 0 ? "error" : "done",
        });
        if (outcome.appliedCount > 0) {
          const ids = [...new Set(outcome.results.filter((item) => item.ok).map((item) => item.entityId))];
          onApplied?.({ entityIds: ids, appliedCount: outcome.appliedCount });
          onClose();
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "Could not apply the changes.";
        setResultMessage(message);
        onToast(message, appliedCount > 0 ? "info" : "error");
        setProgress({
          done,
          total,
          currentEntityTitle: firstTitle,
          failedCount: failedCount + (appliedCount === 0 ? 1 : 0),
          status: "error",
        });
        // Audit ~846-905: field writes already done — still notify when appliedCount > 0.
        if (appliedCount > 0) {
          const ids = [...new Set(results.filter((item) => item.ok).map((item) => item.entityId))];
          onApplied?.({ entityIds: ids, appliedCount });
          onClose();
        }
      } finally {
        setApplying(false);
      }
    })();
  }

  const grouped = loadIds.map((entityId) => ({
    entityId,
    entity: entitiesById.get(entityId),
    fields: orderedConflictFields(loadedRows[entityId] ?? []),
  }));
  const truncatedLoad = entityIds.length > MAX_LOAD_ENTITIES;
  const titleText = pluralFields(entityIds.length, adapter.entityNoun, adapter.entityNounPlural);

  const model: ConflictResolverModel = {
    adapter,
    entityIds,
    focusedEntityId,
    loadIds,
    entitiesById,
    grouped,
    allRows,
    selectableRows,
    selections,
    selectedCount,
    preview,
    resultMessage,
    loading,
    previewLoading,
    applying,
    checkRunning,
    busy,
    supportsWholeRecord,
    truncatedLoad,
    titleText,
    focusedRef,
    progress,
  };

  const actions: ConflictResolverActions = {
    closeAll,
    closePreview,
    toggleSelection,
    selectAll,
    runApplyPreview,
    confirm,
    enableLanguageInShopify: (localeCode: string) => {
      void enableLanguageInShopifyAction(localeCode);
    },
    selectionKeyFor: selectionKey,
  };

  return { model, actions };
}
