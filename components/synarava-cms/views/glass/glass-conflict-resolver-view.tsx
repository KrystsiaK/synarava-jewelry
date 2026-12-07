"use client";

/**
 * Glass ConflictResolver root view — same structure/actions as classic,
 * different color/radius/type/motion language under .adm-glass.
 */

import "@/components/synarava-cms/views/glass/adm-glass.css";

import { GitCompareArrows, X } from "lucide-react";

import { resolveConflictEntitySummary } from "@/components/synarava-cms/conflict-resolver-confirm";
import {
  CONFLICT_DIRECTIONS,
  MAX_LOAD_ENTITIES,
} from "@/components/synarava-cms/conflict-resolver-shared";
import type { ConflictResolverViewRootProps } from "@/components/synarava-cms/conflict-resolver-view";
import {
  GlassBusyOverlay,
  GlassButton,
  GlassCheckRunningBanner,
  GlassConfirmDialog,
  GlassDialog,
  GlassEntityHeader,
  GlassFieldCard,
  GlassFooter,
  GlassLoadingStatus,
  GlassNote,
  partitionFieldsByAffectsSite,
} from "@/components/synarava-cms/views/glass/parts";

export function GlassConflictResolverView({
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
    progress,
  } = model;

  return (
    <>
      <GlassDialog
        open={!preview}
        ariaLabel={adapter.ariaLabel}
        applying={applying}
        onClose={actions.closeAll}
      >
        <header className="adm-glass__header">
          <div className="adm-glass__header-main">
            <div className="adm-glass__icon-tile" aria-hidden="true">
              <GitCompareArrows className="size-5" strokeWidth={2.2} />
            </div>
            <div className="min-w-0">
              <h2 className="adm-glass__title">
                {titleText} needs a decision
              </h2>
              <p className="adm-glass__caption mt-1 max-w-2xl">
                Pick Shopify or Synarava for each conflict. Nothing is written until you apply.
              </p>
            </div>
          </div>
          <GlassButton
            variant="ghost"
            className="adm-glass__close !h-[30px] !w-[30px] !p-0"
            onClick={actions.closeAll}
            disabled={applying}
            aria-label="Close conflicts"
          >
            <X className="size-3.5" aria-hidden="true" />
          </GlassButton>
        </header>
        <div className="flex min-h-0 flex-col">
          {checkRunning ? <GlassCheckRunningBanner /> : null}
          <div className="adm-glass__scroll">
            {loading && allRows.length === 0 ? (
              <GlassLoadingStatus>Loading live comparison…</GlassLoadingStatus>
            ) : null}
            {!loading && entityIds.length === 0 ? (
              <p className="adm-glass__body py-8 text-center">
                Nothing differs right now. Use the Shopify button in the top bar to refresh.
              </p>
            ) : null}
            {truncatedLoad ? (
              <GlassNote tone="warning">
                Showing the first {MAX_LOAD_ENTITIES} of {entityIds.length} items. Resolve these, then open again for the rest.
              </GlassNote>
            ) : null}
            {grouped.map(({ entityId, entity, fields }) => {
              const summary = resolveConflictEntitySummary({
                id: entityId,
                entityNoun: adapter.entityNoun,
                entity,
                fields,
              });
              const { site, shopifyOnly } = partitionFieldsByAffectsSite(fields);
              return (
                <article
                  key={entityId}
                  ref={entityId === focusedEntityId ? focusedRef : undefined}
                  tabIndex={entityId === focusedEntityId ? -1 : undefined}
                  className="adm-glass__entity focus-visible:outline-2 focus-visible:outline-[rgba(139,92,255,0.45)]"
                >
                  <GlassEntityHeader
                    summary={summary}
                    entityNoun={adapter.entityNoun}
                    showAffectsLegend={fields.length > 0}
                  />
                  {fields.length === 0 && !loading ? (
                    <GlassNote>Nothing differs for this item in the current view.</GlassNote>
                  ) : null}
                  {site.length > 0 ? (
                    <div className="adm-glass__field-group adm-glass__field-group--site">
                      <div className="adm-glass__cards">
                        {site.map((field) => (
                          <GlassFieldCard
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
                      </div>
                    </div>
                  ) : null}
                  {shopifyOnly.length > 0 ? (
                    <div className="adm-glass__field-group adm-glass__field-group--shopify">
                      <div className="adm-glass__cards">
                        {shopifyOnly.map((field) => (
                          <GlassFieldCard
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
                      </div>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        </div>
        <GlassFooter
          applying={applying}
          busy={busy}
          selectedCount={selectedCount}
          selectableCount={selectableRows.length}
          onClose={actions.closeAll}
          onSelectAllShopify={() => actions.selectAll(CONFLICT_DIRECTIONS.SHOPIFY_TO_SYNARAVA)}
          onSelectAllOurs={() => actions.selectAll(CONFLICT_DIRECTIONS.SYNARAVA_TO_SHOPIFY)}
          onApply={actions.runApplyPreview}
        />
      </GlassDialog>
      {preview ? (
        <GlassConfirmDialog
          preview={preview}
          entitiesById={entitiesById}
          entityNoun={adapter.entityNoun}
          applying={applying}
          resultMessage={resultMessage}
          onClose={actions.closePreview}
          onConfirm={actions.confirm}
          progress={progress}
        />
      ) : null}
      {previewLoading ? <GlassBusyOverlay mode="toast" label="Building preview…" /> : null}
      {/* Progress lives on the Confirm button — no blocking overlay while applying. */}
    </>
  );
}
