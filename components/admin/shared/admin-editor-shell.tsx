"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";

import { sizedImage } from "@/components/admin/products/product-helpers";
import { ProgressBar, SaveButtons } from "@/components/admin/products/product-sync-strip";
import { AdminAlert, AdminButton, AdminIcon, AdminPanel, type AdminIconName } from "@/components/synarava-cms";

/** Header, language bar and frame shared by collection and page editors. */
export function AdminEditorShell({
  backHref,
  backLabel,
  noun,
  name,
  slug,
  unsavedSlugLabel = "Not saved yet",
  photoUrl,
  icon,
  workflowState,
  status,
  actions,
  pending,
  dirty = false,
  onSave,
  locales,
  aside,
  error,
  saveControl,
  children,
}: {
  backHref: string;
  backLabel: string;
  noun: "collection" | "page";
  name: string;
  slug?: string;
  unsavedSlugLabel?: string;
  photoUrl?: string | null;
  icon?: AdminIconName;
  workflowState: string;
  status?: ReactNode;
  actions?: ReactNode;
  pending: boolean;
  dirty?: boolean;
  onSave: () => void;
  locales?: ReactNode;
  aside?: ReactNode;
  error?: string;
  /** Replaces the default SaveButtons, e.g. Create page. */
  saveControl?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <div className="adm-pe-header">
        <div className="adm-pe-identity">
          <Link
            href={backHref}
            className="adm-pe-back"
            aria-label={backLabel}
            title={backLabel}
          >
            <ChevronLeft aria-hidden="true" />
          </Link>
          {photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="adm-pe-thumb" src={sizedImage(photoUrl, 200)} alt="" width={60} height={60} />
          ) : icon ? (
            <span className="adm-pe-thumb adm-page-tile" aria-hidden="true">
              <AdminIcon name={icon} size={28} />
            </span>
          ) : null}
          <div className="min-w-0">
            <h1 className="adm-pe-name">{name}</h1>
            <p className="adm-pe-slug">
              {slug ? `/${slug}` : unsavedSlugLabel}
              <span data-state={workflowState}>{workflowState === "PUBLISHED" ? "Published" : workflowState === "ARCHIVED" ? "Archived" : "Draft"}</span>
            </p>
          </div>
        </div>
        <div className="adm-pe-actions">
          {status}
          {saveControl ?? <SaveButtons noun={noun} onOpenConfirm={onSave} pending={pending} />}
          {actions}
        </div>
      </div>

      <ProgressBar noun={noun} pending={pending} />
      <AdminAlert message={error} />

      <AdminPanel.Root>
        <div className="adm-section-tabs__bar">
          {locales}
          {aside ? <div className="adm-pe-bar-aside">{aside}</div> : null}
          {dirty ? (
            <AdminButton
              className="adm-pe-quick-save"
              variant="primary"
              busy={pending}
              onClick={onSave}
              aria-label="Save changes"
            >
              Save
            </AdminButton>
          ) : null}
        </div>
        {children}
      </AdminPanel.Root>
    </>
  );
}
