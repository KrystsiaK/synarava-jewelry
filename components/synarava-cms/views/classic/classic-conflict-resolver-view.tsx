"use client";

/**
 * Classic ConflictResolver root view — composes presentational parts with the
 * headless model/actions. Visual markup matches the pre-split resolver 1:1.
 */

import { X } from "lucide-react";

import { AdminButton } from "@/components/admin/shared/admin-button";
import { resolveConflictEntitySummary } from "@/components/synarava-cms/conflict-resolver-confirm";
import {
  CONFLICT_DIRECTIONS,
  MAX_LOAD_ENTITIES,
} from "@/components/synarava-cms/conflict-resolver-shared";
import type { ConflictResolverViewRootProps } from "@/components/synarava-cms/conflict-resolver-view";
import {
  ClassicBusyOverlay,
  ClassicCheckRunningBanner,
  ClassicConfirmDialog,
  ClassicDialog,
  ClassicEntityHeader,
  ClassicFieldCard,
  ClassicFooter,
  ClassicLoadingStatus,
  ClassicNote,
} from "@/components/synarava-cms/views/classic/parts";

export function ClassicConflictResolverView({
  model,
  actions,
}: ConflictResolverViewRootProps) {
  const {
    adapter,
    entityIds,
    focusedEntityId,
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
  } = model;

  return (
    <>
      <ClassicDialog
        open={!preview}
        ariaLabel={adapter.ariaLabel}
        applying={applying}
        onClose={actions.closeAll}
      >
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--adm-border)] p-5">
          <div>
            <p className="adm-section-tag">[ CONFLICTS ]</p>
            <h2 className="adm-title-sm mt-2">
              {titleText} need a decision
            </h2>
            <p className="mt-1 max-w-2xl text-xs text-[var(--adm-muted)]">
              Click Shopify (left) or Synarava (right) to choose a side for that conflict. Click again to clear.
              Unchosen conflicts stay as conflicts. Nothing is written until you Apply and confirm the preview.
            </p>
          </div>
          <AdminButton
            variant="ghost"
            className="grid size-11 place-items-center p-0"
            onClick={actions.closeAll}
            disabled={applying}
            aria-label="Close conflicts"
          >
            <X className="size-4" aria-hidden="true" />
          </AdminButton>
        </header>
        <div className="flex min-h-0 flex-col">
          {checkRunning ? <ClassicCheckRunningBanner /> : null}
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5"> // pragma: allowlist secret
            {loading && allRows.length === 0 ? (
              <ClassicLoadingStatus>Loading live comparison…</ClassicLoadingStatus>
            ) : null}
            {!loading && entityIds.length === 0 ? (
              <p className="adm-copy py-8 text-center">
                Nothing differs right now. Use the Shopify button in the top bar to refresh.
              </p>
            ) : null}
            {truncatedLoad ? (
              <ClassicNote tone="warning">
                Showing the first {MAX_LOAD_ENTITIES} of {entityIds.length} items. Resolve these, then open again for the rest.
              </ClassicNote>
            ) : null}
            {grouped.map(({ entityId, entity, fields }) => {
              const summary = resolveConflictEntitySummary({
                id: entityId,
                entityNoun: adapter.entityNoun,
                entity,
                fields,
              });
              return (
                <article
                  key={entityId}
                  ref={entityId === focusedEntityId ? focusedRef : undefined}
                  tabIndex={entityId === focusedEntityId ? -1 : undefined}
                  className="space-y-3 focus-visible:outline-2 focus-visible:outline-[var(--adm-warning)]"
                >
                  <ClassicEntityHeader summary={summary} entityNoun={adapter.entityNoun} />
                  {fields.length === 0 && !loading ? (
                    <ClassicNote>Nothing differs for this item in the current view.</ClassicNote>
                  ) : null}
                  {fields.map((field) => (
                    <ClassicFieldCard
                      key={`${entityId}:${field.fieldKey}`}
                      field={field}
                      selectedDirection={selections[actions.selectionKeyFor(entityId, field.fieldKey)]}
                      busy={busy}
                      supportsWholeRecord={supportsWholeRecord}
                      entityId={entityId}
                      entityNoun={adapter.entityNoun}
                      onToggle={(direction) => actions.toggleSelection(entityId, field, direction)}
                      onBlockedOffer={actions.enableLanguageInShopify}
                    />
                  ))}
                </article>
              );
            })}
          </div>
        </div>
        <ClassicFooter
          applying={applying}
          busy={busy}
          selectedCount={selectedCount}
          selectableCount={selectableRows.length}
          onClose={actions.closeAll}
          onSelectAllShopify={() => actions.selectAll(CONFLICT_DIRECTIONS.SHOPIFY_TO_SYNARAVA)}
          onSelectAllOurs={() => actions.selectAll(CONFLICT_DIRECTIONS.SYNARAVA_TO_SHOPIFY)}
          onApply={actions.runApplyPreview}
        />
      </ClassicDialog>
      {preview ? (
        <ClassicConfirmDialog
          preview={preview}
          entitiesById={entitiesById}
          entityNoun={adapter.entityNoun}
          applying={applying}
          resultMessage={resultMessage}
          onClose={actions.closePreview}
          onConfirm={actions.confirm}
        />
      ) : null}
      {previewLoading ? <ClassicBusyOverlay mode="toast" label="Building preview…" /> : null}
      {applying ? <ClassicBusyOverlay mode="blocking" label="Working with Shopify…" /> : null}
    </>
  );
}
