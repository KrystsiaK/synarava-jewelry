"use client";

import type { ComponentProps, ReactNode } from "react";

import { CollectionLocaleTabs } from "@/components/admin/collections/collection-fields";
import type { CollectionDraft } from "@/components/admin/collections/collection-types";
import { AdminEditorShell } from "@/components/admin/shared/admin-editor-shell";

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
    <AdminEditorShell
      backHref="/admin/collections"
      backLabel="Back to collections"
      noun="collection"
      name={name}
      slug={slug}
      photoUrl={photoUrl}
      workflowState={workflowState}
      status={status}
      actions={actions}
      pending={pending}
      dirty={dirty}
      onSave={onSave}
      locales={locales ? <CollectionLocaleTabs {...locales} /> : null}
      aside={aside}
      error={error}
    >
      {children}
    </AdminEditorShell>
  );
}
