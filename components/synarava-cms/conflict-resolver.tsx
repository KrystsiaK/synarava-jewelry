"use client";

/**
 * ONE conflict-resolution UI for products, collections, and any future entity.
 * Headless logic: `useConflictResolver`. Presentation: `views/glass` (classic remains available).
 * Rows grouped by item; each row = Shopify (left) | Synarava (right) clickable cells.
 * Footer selects only; Apply opens the existing preview/confirm before any write.
 */

import { enableLanguageInShopifyAction } from "@/app/admin/actions/languages";
import {
  CONFLICT_DIRECTION_COPY,
  CONFLICT_DIRECTIONS,
  isWholeRecordField,
  type ConflictApplyEntry,
  type ConflictApplyOutcome,
  type ConflictEntitySummary,
  type ConflictPreviewEntry,
  type ConflictPreviewModel,
  type ConflictResolverAdapter,
  type ConflictResolverProps,
  type ConflictRowModel,
} from "@/components/synarava-cms/conflict-resolver-shared";
import type { ConflictFieldCardProps, ConflictLocaleMarkProps, ConflictValueRowProps } from "@/components/synarava-cms/conflict-resolver-view";
import {
  useConflictResolver,
  useConflictResolverLoadIds,
} from "@/components/synarava-cms/conflict-resolver-hook";
import {
  ClassicEntityHeader,
  ClassicFieldCard,
  ClassicLocaleMark,
  ClassicValueRow,
} from "@/components/synarava-cms/views/classic";
import { glassConflictResolverView } from "@/components/synarava-cms/views/glass";

export {
  CONFLICT_DIRECTIONS,
  CONFLICT_DIRECTION_COPY,
  isWholeRecordField,
  type ConflictEntitySummary,
  type ConflictRowModel,
  type ConflictPreviewEntry,
  type ConflictPreviewModel,
  type ConflictApplyEntry,
  type ConflictApplyOutcome,
  type ConflictResolverAdapter,
};

export function ConflictLocaleMark(props: ConflictLocaleMarkProps) {
  return <ClassicLocaleMark {...props} />;
}

export function ConflictEntityHeader(
  props: Parameters<typeof ClassicEntityHeader>[0],
) {
  return <ClassicEntityHeader {...props} />;
}

export function ConflictValueCell(props: ConflictValueRowProps) {
  return <ClassicValueRow {...props} />;
}

/** Public row — same API as before; wires language enablement by default. */
export function ConflictRow({
  onBlockedOffer,
  ...props
}: Omit<ConflictFieldCardProps, "onBlockedOffer"> & {
  onBlockedOffer?: ConflictFieldCardProps["onBlockedOffer"];
}) {
  return (
    <ClassicFieldCard
      {...props}
      onBlockedOffer={
        onBlockedOffer
        ?? ((localeCode) => {
          void enableLanguageInShopifyAction(localeCode);
        })
      }
    />
  );
}

/**
 * Outer shell: remount the session when the open entity set changes so
 * selections/preview reset without synchronous setState inside an effect.
 */
export function ConflictResolver(props: ConflictResolverProps) {
  const { open, entityIds, focusedEntityId } = props;
  const loadIds = useConflictResolverLoadIds(entityIds, focusedEntityId);

  if (!open) return null;

  const sessionKey = loadIds.join("|") || "empty";
  return <ConflictResolverSession key={sessionKey} {...props} loadIds={loadIds} />;
}

function ConflictResolverSession(
  props: ConflictResolverProps & { loadIds: string[] },
) {
  const { model, actions } = useConflictResolver(props);
  const View = glassConflictResolverView.Root;
  return <View model={model} actions={actions} />;
}
