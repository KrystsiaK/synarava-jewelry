"use client";

import { cloneElement, isValidElement, useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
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
  saveNote,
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
  /** Shown beside Save, e.g. video upload progress and Cancel. */
  saveNote?: ReactNode;
  children: ReactNode;
}) {
  const headerSaveRef = useRef<HTMLDivElement>(null);
  const [headerSaveOutOfView, setHeaderSaveOutOfView] = useState(false);
  const saveButton = saveControl ?? <SaveButtons noun={noun} onOpenConfirm={onSave} pending={pending} />;
  const stickySave = isValidElement(saveButton) ? cloneElement(saveButton as ReactElement) : saveButton;

  useEffect(() => {
    const node = headerSaveRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const root = node.closest(".admin-content");
    const observer = new IntersectionObserver(
      ([entry]) => {
        setHeaderSaveOutOfView(!entry?.isIntersecting);
      },
      { root: root instanceof Element ? root : null, threshold: 0 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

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
          <div
            ref={headerSaveRef}
            className="adm-pe-header-save"
            inert={headerSaveOutOfView || undefined}
            aria-hidden={headerSaveOutOfView || undefined}
          >
            {saveButton}
          </div>
          {saveNote}
          {actions}
        </div>
      </div>

      <ProgressBar noun={noun} pending={pending} />
      <AdminAlert message={error} />

      <AdminPanel.Root>
        <div className="adm-section-tabs__bar">
          {locales}
          {aside ? <div className="adm-pe-bar-aside">{aside}</div> : null}
          {headerSaveOutOfView ? (
            <>
              <span className="adm-pe-sticky-save-spacer" aria-hidden="true" />
              <div className="adm-pe-sticky-save">
                {stickySave}
                {saveNote}
              </div>
            </>
          ) : dirty ? (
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
