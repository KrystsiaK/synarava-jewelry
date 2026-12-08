"use client";

/**
 * Glass ConflictResolver presentational pieces.
 * Props only — no app/, lib/shopify, or server-action imports.
 */

import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Check, GitCompareArrows, Languages, LoaderCircle, X } from "lucide-react";

import {
  describeConflictConfirmChange,
  formatConfirmDirectionSummary,
  formatConflictEntityHeader,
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
  displayGlassSideValue,
  effectiveDirections,
  isLocaleScope,
  isWholeRecordField,
  pluralFields,
  type ConflictApplyProgress,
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
import { AnimatedModal } from "@/components/ui/animated-modal";
import { affectsSiteForConflictField } from "@/lib/sync/field-registry";

type GlassButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost";
};

export function GlassButton({
  variant = "secondary",
  className = "",
  type = "button",
  ...props
}: GlassButtonProps) {
  const tone =
    variant === "primary"
      ? "adm-glass__btn--primary"
      : variant === "ghost"
        ? "adm-glass__btn--ghost"
        : "adm-glass__btn--secondary";
  return (
    <button
      type={type}
      className={`adm-glass__btn ${tone} ${className}`.trim()}
      {...props}
    />
  );
}

export function GlassNote({ children, tone = "muted" }: ConflictNoteProps) {
  if (tone === "warning") {
    return (
      <p role="status" className="adm-glass__note adm-glass__note--warn">
        <span className="adm-glass__warn-mark" aria-hidden="true">!</span>
        <span>{children}</span>
      </p>
    );
  }
  return (
    <p role="status" className="adm-glass__note">
      {children}
    </p>
  );
}

export function GlassLocaleMark({ field }: ConflictLocaleMarkProps) {
  if (!isLocaleScope(field)) {
    return (
      <span className="adm-glass__caption inline-flex items-center gap-1">
        <GitCompareArrows className="size-3" aria-hidden="true" />
        All languages
      </span>
    );
  }
  const languageLabel = field.scope.nativeName?.trim() || field.scope.name;
  return (
    <span
      className="adm-glass__caption inline-flex items-center gap-1"
      title={`${field.scope.name} · ${field.scope.nativeName}`}
    >
      <Languages className="size-3" aria-hidden="true" />
      {field.scope.code.toUpperCase()} · {languageLabel}
    </span>
  );
}

export function GlassAffectsLegend() {
  return (
    <ul className="adm-glass__legend" aria-label="Field impact legend">
      <li className="adm-glass__legend-item">
        <span className="adm-glass__legend-swatch adm-glass__legend-swatch--site" aria-hidden="true" />
        Affects the site
      </li>
      <li className="adm-glass__legend-item">
        <span className="adm-glass__legend-swatch adm-glass__legend-swatch--shopify" aria-hidden="true" />
        Shopify only
      </li>
    </ul>
  );
}

export function GlassEntityHeader({
  summary,
  entityNoun,
  showAffectsLegend = false,
}: ConflictEntityHeaderProps) {
  return (
    <div className="adm-glass__entity-head">
      <h3 className="adm-glass__section-title truncate">
        {formatConflictEntityHeader(summary, entityNoun)}
      </h3>
      {showAffectsLegend ? <GlassAffectsLegend /> : null}
    </div>
  );
}

type GlassConflictField = ConflictFieldCardProps["field"];

/** Split conflict fields into storefront-affecting vs Shopify-only groups. */
export function partitionFieldsByAffectsSite(fields: GlassConflictField[]) {
  const site: GlassConflictField[] = [];
  const shopifyOnly: GlassConflictField[] = [];
  for (const field of fields) {
    if (affectsSiteForConflictField(field)) site.push(field);
    else shopifyOnly.push(field);
  }
  return { site, shopifyOnly };
}

export function GlassValueRow({
  label,
  value,
  selected,
  disabled,
  onSelect,
  chooseLabel,
  previewUrl,
  struck,
  shimmer,
}: ConflictValueRowProps & { struck?: boolean; shimmer?: boolean }) {
  const valueClass = [
    "adm-glass__val",
    value === "—" || value.startsWith("—") ? "adm-glass__val--empty" : "",
    struck ? "adm-glass__val--before" : "",
    shimmer ? "adm-glass__val--after" : "",
  ].filter(Boolean).join(" ");

  const content = (
    <>
      <span className="adm-glass__key">
        {label}:
      </span>
      {previewUrl ? (
        <span className="mt-2 flex items-start gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- conflict preview; broken → hide */}
          <img
            src={previewUrl}
            alt=""
            width={40}
            height={40}
            className="size-10 shrink-0 rounded-[10px] object-cover"
            onError={(event) => {
              event.currentTarget.style.display = "none";
            }}
          />
          <span className={valueClass}>{value}</span>
        </span>
      ) : (
        <span className={valueClass}>{value}</span>
      )}
    </>
  );

  if (!onSelect) {
    return <div className="adm-glass__value" style={{ cursor: "default" }}>{content}</div>;
  }

  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      aria-pressed={selected}
      className={`adm-glass__value${selected ? " adm-glass__value--selected" : ""}`}
    >
      {content}
      <span className="adm-glass__caption mt-3 block font-semibold">
        {selected ? "Selected" : (chooseLabel ?? "Choose this value")}
      </span>
    </button>
  );
}

export function GlassFieldCard({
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
  const selected =
    selectedDirection === CONFLICT_DIRECTIONS.SHOPIFY_TO_SYNARAVA
    || selectedDirection === CONFLICT_DIRECTIONS.SYNARAVA_TO_SHOPIFY;
  const shopifyOnly = !affectsSiteForConflictField(field);

  return (
    <section
      className={`adm-glass__card${selected ? " adm-glass__card--selected" : ""}${shopifyOnly ? " adm-glass__card--shopify-only" : ""}`}
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <GlassLocaleMark field={field} />
        <h3 className="adm-glass__section-title">{field.label}</h3>
        {field.origin === "TRANSLATION" ? (
          <span className="adm-glass__caption">Only this language</span>
        ) : null}
      </div>
      <div className="adm-glass__values">
        {canTakeShopify ? (
          <GlassValueRow
            label="Shopify"
            value={displayGlassSideValue(field, "shopify")}
            previewUrl={field.previewUrl}
            selected={selectedDirection === CONFLICT_DIRECTIONS.SHOPIFY_TO_SYNARAVA}
            disabled={busy}
            chooseLabel={CONFLICT_DIRECTION_COPY.SHOPIFY_TO_SYNARAVA.choose}
            onSelect={() => onToggle(CONFLICT_DIRECTIONS.SHOPIFY_TO_SYNARAVA)}
          />
        ) : (
          <GlassValueRow
            label="Shopify"
            value={displayGlassSideValue(field, "shopify")}
            previewUrl={field.previewUrl}
          />
        )}
        {canKeepOurs ? (
          <GlassValueRow
            label="Synarava (ours)"
            value={displayGlassSideValue(field, "synarava")}
            previewUrl={field.previewUrl}
            selected={selectedDirection === CONFLICT_DIRECTIONS.SYNARAVA_TO_SHOPIFY}
            disabled={busy}
            chooseLabel={CONFLICT_DIRECTION_COPY.SYNARAVA_TO_SHOPIFY.choose}
            onSelect={() => onToggle(CONFLICT_DIRECTIONS.SYNARAVA_TO_SHOPIFY)}
          />
        ) : (
          <GlassValueRow
            label="Synarava (ours)"
            value={displayGlassSideValue(field, "synarava")}
            previewUrl={field.previewUrl}
          />
        )}
      </div>
      {wholeRecord || field.blockedReason ? (
        <div className="adm-glass__note mt-3">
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
                        <Link href={productHref} className="font-semibold underline underline-offset-2">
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
              <GlassButton
                variant="ghost"
                disabled={busy || !onBlockedOffer}
                onClick={() => {
                  const localeCode = field.scope.kind === "LOCALE" ? field.scope.code : null;
                  if (localeCode && onBlockedOffer) onBlockedOffer(localeCode);
                }}
              >
                {field.blockedOffer.label}
              </GlassButton>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function GlassConfirmChangeRow({
  entry,
  entity,
  entityNoun,
}: {
  entry: ConflictConfirmDialogProps["preview"]["entries"][number];
  entity: ConflictConfirmDialogProps["entitiesById"] extends Map<string, infer V> ? V | undefined : never;
  entityNoun: string;
}) {
  const view = describeConflictConfirmChange(entry, entity, entityNoun);
  const targetSelected = view.consequence === "update" || view.consequence === "create" || view.consequence === "remove";
  return (
    <section className={`adm-glass__card${targetSelected ? " adm-glass__card--target" : ""}`}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <GlassLocaleMark field={entry.field} />
        <h3 className="adm-glass__section-title">{view.headline}</h3>
      </div>
      <div className="adm-glass__flow">
        <div>
          <span className="adm-glass__key">{view.sourceLabel}:</span>
          <p className="adm-glass__val">{view.sourceValue}</p>
        </div>
        <div className="adm-glass__arrow" aria-hidden="true">
          <ArrowRight className="size-4" />
        </div>
        <div>
          <span className="adm-glass__key">{view.targetLabel}:</span>
          <p className="adm-glass__val adm-glass__val--before">{view.beforeValue}</p>
          <p className="adm-glass__val adm-glass__val--after mt-1">{view.afterValue}</p>
        </div>
      </div>
      {view.consequence === "remove" ? (
        <p className="adm-glass__caption mt-3">Linked products stay.</p>
      ) : null}
      {entry.willClearNonEmptyValue && view.consequence !== "remove" ? (
        <GlassNote tone="warning">This clears a value that is not empty today.</GlassNote>
      ) : null}
      {entry.impactNote ? (
        <p className="adm-glass__caption mt-3 font-semibold" role="status">{entry.impactNote}</p>
      ) : null}
    </section>
  );
}

function confirmProgressLabel(progress: ConflictApplyProgress | null | undefined): string {
  if (!progress || progress.status === "idle") return "Confirm changes";
  if (progress.status === "done" && progress.failedCount === 0) return "✓ Applied";
  if (progress.status === "error" || progress.failedCount > 0) {
    return `${progress.done} of ${progress.total} applied · ${progress.failedCount} failed`;
  }
  const shown = Math.min(progress.total, Math.max(1, progress.done + 1));
  return `Applying ${shown} of ${progress.total}`;
}

export function GlassConfirmFooter({
  directionSummary,
  hasClears,
  clearAckLabel,
  acknowledgeClears,
  onAcknowledgeChange,
  applying,
  canConfirm,
  onClose,
  onConfirm,
  progress = null,
}: ConflictConfirmFooterProps) {
  const label = confirmProgressLabel(progress);
  const ratio = progress && progress.total > 0
    ? Math.min(1, progress.done / progress.total)
    : applying
      ? 0
      : 0;
  const fillStyle = progress && (progress.status === "applying" || progress.status === "done" || progress.status === "error")
    ? {
        ["--adm-glass-progress" as string]: `${Math.round(ratio * 100)}%`,
      }
    : undefined;
  const progressTone = progress?.status === "error" || (progress && progress.failedCount > 0)
    ? "adm-glass__btn--progress-error"
    : progress?.status === "done"
      ? "adm-glass__btn--progress-done"
      : progress
        ? "adm-glass__btn--progress"
        : "";

  return (
    <footer className="adm-glass__footer">
      <div className="min-w-0 space-y-2">
        {progress?.currentEntityTitle ? (
          <p className="adm-glass__caption font-semibold" aria-live="polite">
            {progress.currentEntityTitle}
          </p>
        ) : null}
        <p className="adm-glass__caption font-semibold" role="status">{directionSummary}</p>
        {hasClears ? (
          <label className="adm-glass__caption flex max-w-xl items-start gap-2">
            <input
              type="checkbox"
              checked={acknowledgeClears}
              onChange={(event) => onAcknowledgeChange(event.target.checked)}
              className="mt-0.5"
              disabled={applying}
            />
            <span>{clearAckLabel}</span>
          </label>
        ) : (
          <span className="adm-glass__caption">Nothing changes until you confirm.</span>
        )}
      </div>
      <div className="flex gap-2">
        <GlassButton variant="secondary" onClick={onClose} disabled={applying}>
          Cancel
        </GlassButton>
        <GlassButton
          variant="primary"
          className={progressTone}
          style={fillStyle}
          onClick={onConfirm}
          disabled={applying || !canConfirm}
          aria-live="polite"
        >
          {label}
        </GlassButton>
      </div>
    </footer>
  );
}

export function GlassConfirmDialog({
  preview,
  entitiesById,
  entityNoun,
  applying,
  resultMessage,
  onClose,
  onConfirm,
  progress = null,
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
      portalClassName="admin-modal-root adm-glass-root"
      zIndexClassName="z-[400]"
      backdropZIndexClassName="z-[390]"
      className="adm-glass adm-glass__panel pointer-events-[initial] grid max-h-[min(90vh,64rem)] w-full max-w-6xl grid-rows-[min-content_minmax(0,1fr)_min-content] overflow-hidden p-0"
    >
      <header className="adm-glass__header">
        <div className="adm-glass__header-main">
          <div className="adm-glass__icon-tile" aria-hidden="true">
            <Check className="size-5" strokeWidth={2.4} />
          </div>
          <div className="min-w-0">
            <h2 className="adm-glass__title">
              Confirm {pluralFields(preview.entries.length, "change", "changes")}
            </h2>
            <p className="adm-glass__caption mt-1">
              Review every change. Values are checked again right before each write.
            </p>
          </div>
        </div>
        <GlassButton
          variant="ghost"
          className="adm-glass__close !h-[30px] !w-[30px] !p-0"
          onClick={onClose}
          disabled={applying}
          aria-label="Close preview"
        >
          <X className="size-3.5" aria-hidden="true" />
        </GlassButton>
      </header>
      <div className="adm-glass__scroll">
        {entryGroups.map(({ entityId, entries }) => {
          const summary = resolveConflictEntitySummary({
            id: entityId,
            entityNoun,
            entity: entitiesById.get(entityId),
            fields: entries.map((entry) => entry.field),
          });
          return (
            <section key={entityId} className="adm-glass__entity">
              <GlassEntityHeader summary={summary} entityNoun={entityNoun} />
              <div className="adm-glass__cards">
                {entries.map((entry) => (
                  <GlassConfirmChangeRow
                    key={`${entry.entityId}:${entry.field.fieldKey}`}
                    entry={entry}
                    entity={entitiesById.get(entry.entityId)}
                    entityNoun={entityNoun}
                  />
                ))}
              </div>
            </section>
          );
        })}
        {preview.excluded.length > 0 ? (
          <section className="adm-glass__card">
            <h3 className="adm-glass__section-title">Not included</h3>
            <ul className="adm-glass__caption mt-2 space-y-2">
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
          <GlassNote tone="warning">
            This batch hit a safety limit. Confirm these changes, then run again for the rest.
          </GlassNote>
        ) : null}
        {resultMessage ? <GlassNote tone="warning">{resultMessage}</GlassNote> : null}
      </div>
      <GlassConfirmFooter
        directionSummary={directionSummary}
        hasClears={hasClears}
        clearAckLabel={clearAckLabel}
        acknowledgeClears={acknowledgeClears}
        onAcknowledgeChange={setAcknowledgeClears}
        applying={applying}
        canConfirm={preview.entries.length > 0 && !(hasClears && !acknowledgeClears)}
        onClose={onClose}
        onConfirm={() => onConfirm(acknowledgeClears)}
        progress={progress}
      />
    </AnimatedModal>
  );
}

export function GlassBusyOverlay({ label, mode }: ConflictBusyOverlayProps) {
  if (mode === "toast") {
    return (
      <div
        className="pointer-events-none fixed inset-x-0 bottom-6 z-[450] grid place-items-center"
        role="status"
        aria-live="polite"
      >
        <span className="adm-glass adm-glass__busy">
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          {label}
        </span>
      </div>
    );
  }
  return (
    <div
      className="fixed inset-0 z-[500] grid place-items-center bg-[color-mix(in_srgb,#1d1d1f_35%,transparent)]"
      role="alertdialog"
      aria-modal="true"
      aria-live="polite"
      aria-label={label}
    >
      <span className="adm-glass adm-glass__busy">
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
        {label}
      </span>
    </div>
  );
}

export function GlassDialog({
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
      portalClassName="admin-modal-root adm-glass-root"
      zIndexClassName="z-[200]"
      backdropZIndexClassName="z-[190]"
      className="adm-glass adm-glass__panel pointer-events-[initial] grid max-h-[min(88vh,60rem)] w-full max-w-5xl grid-rows-[min-content_minmax(0,1fr)_min-content] overflow-hidden p-0"
    >
      {children}
    </AnimatedModal>
  );
}

export function GlassFooter({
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
    <footer className="adm-glass__footer">
      <GlassButton variant="ghost" onClick={onClose} disabled={applying}>
        Close
      </GlassButton>
      <div className="flex flex-wrap items-center gap-2">
        <GlassButton
          variant="secondary"
          disabled={busy || selectableCount === 0}
          onClick={onSelectAllShopify}
        >
          {CONFLICT_UI_COPY.takeShopifyForAll}
        </GlassButton>
        <GlassButton
          variant="secondary"
          disabled={busy || selectableCount === 0}
          onClick={onSelectAllOurs}
        >
          {CONFLICT_UI_COPY.keepOursForAll}
        </GlassButton>
        <span className="adm-glass__caption" aria-live="polite">
          {selectedCount} selected
        </span>
        <GlassButton
          variant="primary"
          disabled={busy || selectedCount === 0}
          onClick={onApply}
        >
          Apply ({selectedCount})
        </GlassButton>
      </div>
    </footer>
  );
}

export function GlassCheckRunningBanner() {
  return (
    <div role="status" className="adm-glass__note adm-glass__note--warn mx-6 mt-5">
      <span className="adm-glass__warn-mark" aria-hidden="true">!</span>
      <span>A Shopify check is running. Choices are paused until it finishes.</span>
    </div>
  );
}

export function GlassLoadingStatus({ children }: { children: ReactNode }) {
  return (
    <p className="adm-glass__caption inline-flex items-center gap-2" role="status">
      <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
      {children}
    </p>
  );
}

export { MAX_LOAD_ENTITIES };
export type { ConflictConfirmConsequence };
