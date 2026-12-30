"use client";

import type { ComponentProps, ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";

import { CollectionLocaleTabs } from "@/components/admin/collections/collection-fields";
import type { CollectionDraft } from "@/components/admin/collections/collection-types";
import { sizedImage } from "@/components/admin/products/product-helpers";
import { ProgressBar, SaveButtons } from "@/components/admin/products/product-sync-strip";
import { AdminAlert, AdminButton, AdminPanel } from "@/components/synarava-cms";

/** Header, language bar and frame of the collection page. New and existing collections share it. */
export function CollectionEditorShell({
  name,
  slug,
  photoUrl,
  workflowState,
  status,
  actions,
  pending,
  dirty = false,
  onSave,
  locales,
  aside,
  error,
  children,
}: {
  name: string;
  slug?: string;
  photoUrl?: string | null;
  workflowState: CollectionDraft["workflowState"];
  /** Shopify state, before Save. */
  status?: ReactNode;
  /** After Save. */
  actions?: ReactNode;
  pending: boolean;
  dirty?: boolean;
  onSave: () => void;
  locales?: ComponentProps<typeof CollectionLocaleTabs>;
  /** Right end of the language bar. */
  aside?: ReactNode;
  error?: string;
  children: ReactNode;
}) {
  return (
    <>
      <div className="adm-pe-header">
        <div className="adm-pe-identity">
          <Link
            href="/admin/collections"
            className="adm-pe-back"
            aria-label="Back to collections"
            title="Back to collections"
          >
            <ChevronLeft aria-hidden="true" />
          </Link>
          {photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="adm-pe-thumb" src={sizedImage(photoUrl, 200)} alt="" width={60} height={60} />
          ) : null}
          <div className="min-w-0">
            <h1 className="adm-pe-name">{name}</h1>
            <p className="adm-pe-slug">
              {slug ? `/${slug}` : "Not saved yet"}
              <span data-state={workflowState}>{workflowState === "PUBLISHED" ? "Published" : "Draft"}</span>
            </p>
          </div>
        </div>
        <div className="adm-pe-actions">
          {status}
          <SaveButtons noun="collection" onOpenConfirm={onSave} pending={pending} />
          {actions}
        </div>
      </div>

      <ProgressBar noun="collection" pending={pending} />
      <AdminAlert message={error} />

      <AdminPanel.Root>
        <div className="adm-section-tabs__bar">
          <CollectionLocaleTabs {...locales} />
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
