"use client";

/**
 * Classic ConflictResolver presentational pieces (1:1 from former conflict-resolver.tsx).
 * Props only — no app/, lib/shopify, or server-action imports.
 */

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, GitCompareArrows, Languages, LoaderCircle, X } from "lucide-react";

import { AdminButton } from "@/components/admin/shared/admin-button";
import { AdminCheckboxControl } from "@/components/admin/shared/admin-checkbox-field";
import {
  describeConflictConfirmChange,
  formatConfirmDirectionSummary,
  groupConfirmEntriesByEntityId,
  resolveConflictEntitySummary,
  summarizeConfirmDirections,
  type ConflictConfirmConsequence,
} from "@/components/synarava-cms/conflict-resolver-confirm";
import {
  CONFLICT_DIRECTION_COPY,
  CONFLICT_DIRECTIONS,
  CONFLICT_UI_COPY,
  MAX_LOAD_ENTITIES,
  displaySideValue,
  effectiveDirections,
  isLocaleScope,
  isWholeRecordField,
  pluralFields,
} from "@/components/synarava-cms/conflict-resolver-shared";
import type {
  ConflictBusyOverlayProps,
  ConflictConfirmDialogProps,
  ConflictConfirmFooterProps,
  ConflictDialogProps,
  ConflictEntityHeaderProps,
  ConflictFieldCardProps,
  ConflictFooterProps,
  ConflictLocaleMarkProps,
  ConflictNoteProps,
  ConflictValueRowProps,
} from "@/components/synarava-cms/conflict-resolver-view";
import { formatConflictEntityHeader } from "@/components/synarava-cms/conflict-resolver-confirm";
import { AnimatedModal } from "@/components/ui/animated-modal";

export function ClassicNote({ children, tone = "muted" }: ConflictNoteProps) {
  return (
    <p
      role="status"
      className={
        tone === "warning"
          ? "rounded-lg border border-[var(--adm-warning)] p-3 text-sm"
          : "rounded-lg border border-[var(--adm-border)] p-3 text-sm text-[var(--adm-muted)]"
      }
    >
      {children}
    </p>
  );
}

export function ClassicLocaleMark({ field }: ConflictLocaleMarkProps) {
  if (!isLocaleScope(field)) {
    return (
      <span className="inline-flex items-center rounded-md border border-[var(--adm-warning)] px-2 py-1 text-[0.68rem] font-semibold motion-safe:transition-colors">
        <GitCompareArrows className="mr-1 size-3" aria-hidden="true" />
        All languages
      </span>
    );
  }
  // Prefer native name (PT · Português); fall back to English language name.
  const languageLabel = field.scope.nativeName?.trim() || field.scope.name;
  return (
    <span
      className="inline-flex items-center rounded-md border border-[var(--adm-warning)] px-2 py-1 text-[0.68rem] font-semibold motion-safe:transition-colors"
      title={`${field.scope.name} · ${field.scope.nativeName}`}
    >
      <Languages className="mr-1 size-3" aria-hidden="true" />
      {field.scope.code.toUpperCase()} · {languageLabel}
    </span>
  );
}

/** Same item header for the conflict list and the Apply confirm dialog. */
export function ClassicEntityHeader({
  summary,
  entityNoun,
}: ConflictEntityHeaderProps) {
  return (
    <div className="border-b border-[var(--adm-border)] pb-2">
      <h3 className="truncate text-sm font-semibold">
        {formatConflictEntityHeader(summary, entityNoun)}
      </h3>
    </div>
  );
}

export function ClassicValueRow({
  label,
  value,
  selected,
  disabled,
  onSelect,
  chooseLabel,
  previewUrl,
}: ConflictValueRowProps) {
  const content = (
    <>
      <span className="block text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-[var(--adm-muted)]">
        {label}
      </span>
      {previewUrl ? (
        <span className="mt-2 flex items-start gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- conflict preview; broken → hide */}
          <img
            src={previewUrl}
            alt=""
            width={40}
            height={40}
            className="size-10 shrink-0 rounded object-cover"
            onError={(event) => {
              event.currentTarget.style.display = "none";
            }}
          />
          <span className="min-w-0 whitespace-pre-wrap break-words text-sm text-[var(--adm-ink)]">
            {value}
          </span>
        </span>
      ) : (
        <span className="mt-2 block whitespace-pre-wrap break-words text-sm text-[var(--adm-ink)]">
          {value}
        </span>
      )}
    </>
  );
  if (!onSelect) {
    return (
      <div className="min-w-0 rounded-lg border border-[var(--adm-border)] bg-[var(--adm-bg)] p-3">
        {content}
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      aria-pressed={selected}
      className="min-h-24 min-w-0 rounded-lg border p-3 text-left motion-safe:transition-colors disabled:cursor-not-allowed disabled:opacity-50"
      style={{
        borderColor: selected ? "var(--adm-warning)" : "var(--adm-border)",
        background: selected
          ? "color-mix(in srgb, var(--adm-warning) 10%, var(--adm-panel))"
          : "var(--adm-bg)",
      }}
    >
      {content}
      <span className="mt-3 block text-xs font-semibold">
        {selected ? "Selected" : (chooseLabel ?? "Choose this value")}
      </span>
    </button>
  );
}

export function ClassicFieldCard({
  field,
  selectedDirection,
  busy,
  supportsWholeRecord,
  entityId,
  entityNoun,
  onToggle,
  onBlockedOffer,
}: ConflictFieldCardProps) {
  const directions = effectiveDirections(field, supportsWholeRecord);
  const canTakeShopify = directions.includes(CONFLICT_DIRECTIONS.SHOPIFY_TO_SYNARAVA);
  const canKeepOurs = directions.includes(CONFLICT_DIRECTIONS.SYNARAVA_TO_SHOPIFY);
  const wholeRecord = supportsWholeRecord && isWholeRecordField(field);
  const productHref = entityNoun === "product" && entityId && !entityId.startsWith("shopify:")
    ? `/admin/products/${entityId}`
    : null;

  return (
    <section className="rounded-xl border border-[var(--adm-border)] p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <ClassicLocaleMark field={field} />
        <h3 className="text-sm font-semibold">{field.label}</h3>
        {field.origin === "TRANSLATION" ? (
          <span className="text-xs text-[var(--adm-muted)]">Only this language</span>
        ) : null}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {canTakeShopify ? (
          <ClassicValueRow
            label="Shopify"
            value={displaySideValue(field, "shopify")}
            previewUrl={field.previewUrl}
            selected={selectedDirection === CONFLICT_DIRECTIONS.SHOPIFY_TO_SYNARAVA}
            disabled={busy}
            chooseLabel={CONFLICT_DIRECTION_COPY.SHOPIFY_TO_SYNARAVA.choose}
            onSelect={() => onToggle(CONFLICT_DIRECTIONS.SHOPIFY_TO_SYNARAVA)}
          />
        ) : (
          <ClassicValueRow
            label="Shopify"
            value={displaySideValue(field, "shopify")}
            previewUrl={field.previewUrl}
          />
        )}
        {canKeepOurs ? (
          <ClassicValueRow
            label="Synarava (ours)"
            value={displaySideValue(field, "synarava")}
            previewUrl={field.previewUrl}
            selected={selectedDirection === CONFLICT_DIRECTIONS.SYNARAVA_TO_SHOPIFY}
            disabled={busy}
            chooseLabel={CONFLICT_DIRECTION_COPY.SYNARAVA_TO_SHOPIFY.choose}
            onSelect={() => onToggle(CONFLICT_DIRECTIONS.SYNARAVA_TO_SHOPIFY)}
          />
        ) : (
          <ClassicValueRow
            label="Synarava (ours)"
            value={displaySideValue(field, "synarava")}
            previewUrl={field.previewUrl}
          />
        )}
      </div>
      {wholeRecord || field.blockedReason ? (
        <div className="mt-3 rounded-lg bg-[color-mix(in_srgb,var(--adm-conflict)_12%,transparent)] p-3 text-xs text-[var(--adm-muted)]">
          <p>
            {wholeRecord && canKeepOurs && canTakeShopify
              ? "Choosing a side syncs the whole product commerce record (preview lists every field that will change)."
              : field.blockedReason
                ? (
                  <>
                    {directions.length === 0 && !wholeRecord
                      ? `Cannot choose here: ${field.blockedReason}`
                      : field.blockedReason}
                    {productHref ? (
                      <>
                        {" "}
                        <Link
                          href={productHref}
                          className="font-semibold text-[var(--adm-fg)] underline underline-offset-2"
                        >
                          Open product
                        </Link>
                      </>
                    ) : null}
                  </>
                )
                : "Choosing a side syncs the whole product commerce record (preview lists every field that will change)."}
          </p>
          {field.blockedOffer && field.scope.kind === "LOCALE" ? (
            <div className="mt-2">
              <AdminButton
                variant="ghost"
                disabled={busy || !onBlockedOffer}
                onClick={() => {
                  const localeCode = field.scope.kind === "LOCALE" ? field.scope.code : null;
                  if (localeCode && onBlockedOffer) onBlockedOffer(localeCode);
                }}
              >
                {field.blockedOffer.label}
              </AdminButton>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function confirmConsequenceClass(consequence: ConflictConfirmConsequence): string {
  if (consequence === "create") return "adm-conflict-confirm__row--create";
  if (consequence === "remove") return "adm-conflict-confirm__row--remove";
  return "adm-conflict-confirm__row--update";
}

function ConflictConfirmFlowArrow() {
  return (
    <div className="adm-conflict-flow" aria-hidden="true">
      <span className="adm-conflict-flow__line" />
      <span className="adm-conflict-flow__pulse" />
      <ArrowRight className="adm-conflict-flow__icon size-4" />
    </div>
  );
}

function ClassicConfirmChangeRow({
  entry,
  entity,
  entityNoun,
}: {
  entry: ConflictConfirmDialogProps["preview"]["entries"][number];
  entity: ConflictConfirmDialogProps["entitiesById"] extends Map<string, infer V> ? V | undefined : never;
  entityNoun: string;
}) {
  const view = describeConflictConfirmChange(entry, entity, entityNoun);
  return (
    <section
      className={`adm-conflict-confirm__row rounded-xl border p-4 ${confirmConsequenceClass(view.consequence)}`}
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <ClassicLocaleMark field={entry.field} />
        <h3 className="text-sm font-semibold">{view.headline}</h3>
      </div>
      <div className="adm-conflict-confirm__flow">
        <div className="adm-conflict-confirm__cell">
          <span className="block text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-[var(--adm-muted)]">
            {view.sourceLabel}
          </span>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[var(--adm-ink)]">
            {view.sourceValue}
          </p>
        </div>
        <ConflictConfirmFlowArrow />
        <div className={`adm-conflict-confirm__cell adm-conflict-confirm__cell--target-${view.consequence}`}>
          <span className="block text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-[var(--adm-muted)]">
            {view.targetLabel}
          </span>
          <p className="adm-conflict-confirm__before mt-2 whitespace-pre-wrap break-words text-sm">
            {view.beforeValue}
          </p>
          <p className="adm-conflict-confirm__after mt-1 whitespace-pre-wrap break-words text-sm">
            {view.afterValue}
          </p>
        </div>
      </div>
      {view.consequence === "remove" ? (
        <p className="mt-3 text-xs text-[var(--adm-muted)]">
          Linked products stay.
        </p>
      ) : null}
      {entry.willClearNonEmptyValue && view.consequence !== "remove" ? (
        <p className="mt-3 text-xs font-semibold text-[var(--adm-warning)]">
          This clears a value that is not empty today.
        </p>
      ) : null}
      {entry.impactNote ? (
        <p className="mt-3 text-xs font-semibold text-[var(--adm-warning)]" role="status">
          {entry.impactNote}
        </p>
      ) : null}
    </section>
  );
}

export function ClassicConfirmFooter({
  directionSummary,
  hasClears,
  clearAckLabel,
  acknowledgeClears,
  onAcknowledgeChange,
  applying,
  canConfirm,
  onClose,
  onConfirm,
}: ConflictConfirmFooterProps) {
  return (
    <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--adm-border)] bg-[var(--adm-panel)] p-4">
      <div className="min-w-0 space-y-2">
        <p className="text-xs font-semibold text-[var(--adm-ink)]" role="status">
          {directionSummary}
        </p>
        {hasClears ? (
          <AdminCheckboxControl
            className="max-w-xl text-xs"
            checked={acknowledgeClears}
            onChange={(event) => onAcknowledgeChange(event.target.checked)}
            label={clearAckLabel}
            labelClassName="text-xs leading-5"
          />
        ) : (
          <span className="text-xs text-[var(--adm-muted)]">
            Nothing changes until you confirm.
          </span>
        )}
      </div>
      <div className="flex gap-2">
        <AdminButton variant="secondary" onClick={onClose} disabled={applying}>
          Cancel
        </AdminButton>
        <AdminButton
          variant="primary"
          onClick={onConfirm}
          disabled={applying || !canConfirm}
        >
          {applying ? "Applying…" : "Confirm changes"}
        </AdminButton>
      </div>
    </footer>
  );
}

export function ClassicConfirmDialog({
  preview,
  entitiesById,
  entityNoun,
  applying,
  resultMessage,
  onClose,
  onConfirm,
}: ConflictConfirmDialogProps) {
  const [acknowledgeClears, setAcknowledgeClears] = useState(false);
  const hasClears = preview.entries.some((entry) => entry.willClearNonEmptyValue);
  const hasPresenceDelete = preview.entries.some((entry) =>
    entry.field.origin === "PRESENCE"
    && entry.field.presenceDifference?.kind === "SYNARAVA_ONLY"
    && entry.direction === CONFLICT_DIRECTIONS.SHOPIFY_TO_SYNARAVA,
  );
  const clearAckLabel = hasPresenceDelete
    ? CONFLICT_UI_COPY.clearAckPresenceDelete
    : CONFLICT_UI_COPY.clearAckEmptyValues;
  const directionSummary = formatConfirmDirectionSummary(
    summarizeConfirmDirections(preview.entries),
  );
  const entryGroups = groupConfirmEntriesByEntityId(preview.entries);

  return (
    <AnimatedModal
      open
      onClose={applying ? () => undefined : onClose}
      ariaLabel="Confirm changes before writing"
      portalClassName="admin-modal-root"
      zIndexClassName="z-[400]"
      backdropZIndexClassName="z-[390]"
      className="adm-panel pointer-events-auto grid max-h-[min(90vh,64rem)] w-full max-w-6xl grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden p-0" // pragma: allowlist secret
    >
      <header className="flex items-start justify-between gap-3 border-b border-[var(--adm-border)] p-5">
        <div>
          <p className="adm-section-tag">[ PREVIEW — REQUIRED ]</p>
          <h2 className="adm-title-sm mt-2">
            Confirm {pluralFields(preview.entries.length, "change", "changes")}
          </h2>
          <p className="mt-1 text-xs text-[var(--adm-muted)]">
            Review every change. Values are checked again immediately before each write.
          </p>
        </div>
        <AdminButton
          variant="ghost"
          className="grid size-11 place-items-center p-0"
          onClick={onClose}
          disabled={applying}
          aria-label="Close preview"
        >
          <X className="size-4" aria-hidden="true" />
        </AdminButton>
      </header>
      <div className="adm-conflict-confirm min-h-0 space-y-6 overflow-y-auto p-5"> // pragma: allowlist secret
        {entryGroups.map(({ entityId, entries }) => {
          const summary = resolveConflictEntitySummary({
            id: entityId,
            entityNoun,
            entity: entitiesById.get(entityId),
            fields: entries.map((entry) => entry.field),
          });
          return (
            <section key={entityId} className="space-y-3">
              <ClassicEntityHeader summary={summary} entityNoun={entityNoun} />
              {entries.map((entry) => (
                <ClassicConfirmChangeRow
                  key={`${entry.entityId}:${entry.field.fieldKey}`}
                  entry={entry}
                  entity={entitiesById.get(entry.entityId)}
                  entityNoun={entityNoun}
                />
              ))}
            </section>
          );
        })}
        {preview.excluded.length > 0 ? (
          <section className="rounded-xl border border-[var(--adm-warning)] p-4">
            <h3 className="text-sm font-semibold">Not included</h3>
            <ul className="mt-2 space-y-2 text-xs text-[var(--adm-muted)]">
              {preview.excluded.map((item) => {
                const title = resolveConflictEntitySummary({
                  id: item.entityId,
                  entityNoun,
                  entity: entitiesById.get(item.entityId),
                }).name;
                return (
                  <li key={`${item.entityId}:${item.fieldKey}`}>
                    {title} · {item.label}: {item.reason}
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
        {preview.truncated ? (
          <ClassicNote tone="warning">
            This batch hit a safety limit. Confirm these changes, then run again for the rest.
          </ClassicNote>
        ) : null}
        {resultMessage ? <ClassicNote tone="warning">{resultMessage}</ClassicNote> : null}
      </div>
      <ClassicConfirmFooter
        directionSummary={directionSummary}
        hasClears={hasClears}
        clearAckLabel={clearAckLabel}
        acknowledgeClears={acknowledgeClears}
        onAcknowledgeChange={setAcknowledgeClears}
        applying={applying}
        canConfirm={preview.entries.length > 0 && !(hasClears && !acknowledgeClears)}
        onClose={onClose}
        onConfirm={() => onConfirm(acknowledgeClears)}
      />
    </AnimatedModal>
  );
}

export function ClassicBusyOverlay({
  label,
  mode,
}: ConflictBusyOverlayProps) {
  if (mode === "toast") {
    return (
      <div
        className="pointer-events-none fixed inset-x-0 bottom-6 z-[450] grid place-items-center"
        role="status"
        aria-live="polite"
      >
        <span className="inline-flex items-center gap-2 rounded-xl border border-[var(--adm-border)] bg-[var(--adm-panel)] px-4 py-3 text-sm font-semibold shadow-xl">
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          {label}
        </span>
      </div>
    );
  }
  return (
    <div
      className="fixed inset-0 z-[500] grid place-items-center bg-[color-mix(in_srgb,var(--adm-bg)_55%,transparent)]"
      role="alertdialog"
      aria-modal="true"
      aria-live="polite"
      aria-label={label}
    >
      <span className="inline-flex items-center gap-2 rounded-xl border border-[var(--adm-border)] bg-[var(--adm-panel)] px-4 py-3 text-sm font-semibold shadow-xl">
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
        {label}
      </span>
    </div>
  );
}

export function ClassicDialog({
  open,
  ariaLabel,
  applying,
  onClose,
  children,
}: ConflictDialogProps) {
  return (
    <AnimatedModal
      open={open}
      onClose={applying ? () => undefined : onClose}
      ariaLabel={ariaLabel}
      portalClassName="admin-modal-root"
      zIndexClassName="z-[200]"
      backdropZIndexClassName="z-[190]"
      className="adm-panel pointer-events-auto grid max-h-[min(88vh,60rem)] w-full max-w-5xl grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden p-0" // pragma: allowlist secret
    >
      {children}
    </AnimatedModal>
  );
}

export function ClassicFooter({
  applying,
  busy,
  selectedCount,
  selectableCount,
  onClose,
  onSelectAllShopify,
  onSelectAllOurs,
  onApply,
}: ConflictFooterProps) {
  return (
    <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--adm-border)] bg-[var(--adm-panel)] p-4">
      <AdminButton variant="ghost" onClick={onClose} disabled={applying}>
        Close
      </AdminButton>
      <div className="flex flex-wrap items-center gap-2">
        <AdminButton
          variant="secondary"
          disabled={busy || selectableCount === 0}
          onClick={onSelectAllShopify}
        >
          {CONFLICT_UI_COPY.takeShopifyForAll}
        </AdminButton>
        <AdminButton
          variant="secondary"
          disabled={busy || selectableCount === 0}
          onClick={onSelectAllOurs}
        >
          {CONFLICT_UI_COPY.keepOursForAll}
        </AdminButton>
        <span className="text-xs text-[var(--adm-muted)]" aria-live="polite">
          {selectedCount} selected
        </span>
        <AdminButton
          variant="primary"
          disabled={busy || selectedCount === 0}
          onClick={onApply}
        >
          Apply ({selectedCount})
        </AdminButton>
      </div>
    </footer>
  );
}

export function ClassicCheckRunningBanner() {
  return (
    <div
      role="status"
      className="mx-5 mt-5 flex shrink-0 items-start gap-2 rounded-lg border border-[var(--adm-warning)] p-3 text-sm"
      style={{
        background: "color-mix(in srgb, var(--adm-warning) 10%, var(--adm-panel))",
        color: "var(--adm-warning)",
      }}
    >
      <AlertTriangle size={14} strokeWidth={1.8} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>A Shopify check is running. Choices are paused until it finishes.</span>
    </div>
  );
}

export function ClassicLoadingStatus({ children }: { children: ReactNode }) {
  return (
    <p className="inline-flex items-center gap-2 text-sm text-[var(--adm-muted)]" role="status">
      <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
      {children}
    </p>
  );
}

export { MAX_LOAD_ENTITIES };
