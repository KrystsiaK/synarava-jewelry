"use client";

import { AdminButton, type AdminButtonVariant } from "@/components/admin/shared/admin-button";

export type AdminUnsavedBarProps = {
  label: string;
  onDiscard: () => void;
  onSave: () => void;
  discardLabel: string;
  saveLabel: string;
  saveVariant?: AdminButtonVariant;
  pending?: boolean;
  error?: string;
};

/**
 * Sticky unsaved-changes bar. One chrome for a single record and for a list.
 * The negative offsets cancel the bottom padding of `.admin-content` (admin layout),
 * so the bar sits on the screen edge with no text showing under it.
 */
export function AdminUnsavedBar({
  label,
  onDiscard,
  onSave,
  discardLabel,
  saveLabel,
  saveVariant = "primary",
  pending = false,
  error,
}: AdminUnsavedBarProps) {
  return (
    <div
      data-component="AdminUnsavedBar"
      className="sticky -bottom-4 z-10 md:-bottom-6 xl:-bottom-8 flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3"
      style={{
        background: "var(--adm-panel, #ffffff)",
        borderColor: "var(--adm-border, rgba(66, 55, 42, 0.18))",
      }}
    >
      <div className="min-w-0">
        <p className="text-sm font-semibold">{label}</p>
        {error ? (
          <p role="alert" className="mt-1 text-sm" style={{ color: "var(--adm-danger-ink, #9d3836)" }}>
            {error}
          </p>
        ) : null}
      </div>
      <div className="flex gap-2">
        <AdminButton variant="secondary" disabled={pending} onClick={onDiscard}>
          {discardLabel}
        </AdminButton>
        <AdminButton variant={saveVariant} busy={pending} onClick={onSave}>
          {saveLabel}
        </AdminButton>
      </div>
    </div>
  );
}
