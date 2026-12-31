"use client";

import { AdminIconButton } from "@/components/admin/shared/admin-icon-button";
import { AdminIcon } from "@/components/admin/shared/admin-icons";

export type CatalogRowAction = "publish" | "draft" | "archive" | "delete";

/** Icon actions of a catalog card. Products and collections share one set. */
export function CatalogRowActions({
  noun,
  status,
  onDetails,
  onAction,
  hideDelete = false,
}: {
  noun: "product" | "collection" | "page";
  status: string;
  onDetails: () => void;
  onAction: (action: CatalogRowAction) => void;
  hideDelete?: boolean;
}) {
  return (
    <div className="adm-catalog-card__actions">
      <AdminIconButton label="Details" tooltip="Record details and version history" onClick={onDetails}>
        <AdminIcon name="info" />
      </AdminIconButton>
      {status === "PUBLISHED" ? (
        <AdminIconButton
          label="Draft"
          tooltip="Move to draft — hide from the public storefront"
          onClick={() => onAction("draft")}
        >
          <AdminIcon name="eyeSlash" />
        </AdminIconButton>
      ) : (
        <AdminIconButton
          label="Publish"
          tooltip="Publish to the public storefront"
          onClick={() => onAction("publish")}
          disabled={status === "ARCHIVED"}
        >
          <AdminIcon name="eye" />
        </AdminIconButton>
      )}
      {status === "ARCHIVED" ? (
        <AdminIconButton label="Restore" tooltip="Restore from archive to draft" onClick={() => onAction("draft")}>
          <AdminIcon name="arrowCounterClockwise" />
        </AdminIconButton>
      ) : (
        <AdminIconButton
          label="Archive"
          tooltip="Archive — hide from the site but keep the record"
          onClick={() => onAction("archive")}
        >
          <AdminIcon name="archive" />
        </AdminIconButton>
      )}
      {hideDelete ? null : (
        <AdminIconButton
          label="Delete"
          tooltip={`Permanently delete this ${noun}`}
          tone="danger"
          onClick={() => onAction("delete")}
        >
          <AdminIcon name="trash" />
        </AdminIconButton>
      )}
    </div>
  );
}
