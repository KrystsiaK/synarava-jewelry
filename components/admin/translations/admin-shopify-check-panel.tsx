"use client";

import Link from "next/link";

import { AdminIcon, type AdminIconName } from "@/components/admin/shared/admin-icons";
import { sumReconcileProgress } from "@/lib/shopify/catalog-check-progress";
import type { ReconcileEntityType, ReconcileProgress } from "@/lib/shopify/reconciliation-types";

const GROUPS: ReadonlyArray<{ type: ReconcileEntityType; label: string; icon: AdminIconName }> = [
  { type: "PRODUCT", label: "Products", icon: "tag" },
  { type: "COLLECTION", label: "Collections", icon: "stack" },
  { type: "PAGE", label: "Pages", icon: "files" },
  { type: "STOREFRONT_COPY", label: "Shared", icon: "layout" },
];

/** What the last (or running) Shopify check covered and what failed. */
export function AdminShopifyCheckPanel({
  when,
  progress,
  detail,
  canCheck,
  onCheck,
  onNavigate,
}: {
  when: string;
  progress: ReconcileProgress | null;
  /** Reason that belongs to the whole check, not to one item. */
  detail: string | null;
  canCheck: boolean;
  onCheck: () => void;
  onNavigate: () => void;
}) {
  const unlisted = progress ? sumReconcileProgress(progress).failed - progress.failed.length : 0;
  return (
    <>
      <div className="adm-check-panel__head">
        <div>
          <h2>Shopify check</h2>
          <p>{when}</p>
        </div>
        <button type="button" className="adm-check-panel__again" disabled={!canCheck} onClick={onCheck}>
          <AdminIcon name="arrowsClockwise" size={16} />
          Check again
        </button>
      </div>
      {detail ? <p className="adm-check-panel__detail">{detail}</p> : null}
      {progress ? (
        <ul className="adm-check-panel__groups">
          {GROUPS.filter(({ type }) => progress.groups[type].total > 0).map(({ type, label, icon }) => {
            const { checked, failed, total } = progress.groups[type];
            return (
              <li key={type}>
                <AdminIcon name={icon} size={17} />
                <span>{label}</span>
                {failed > 0 ? <b className="adm-sync-signal__failed">{failed} failed</b> : null}
                <em><strong>{checked}</strong> of {total}</em>
                <i aria-hidden="true">
                  <i style={{ width: `${(checked / total) * 100}%` }} />
                  <i data-failed="true" style={{ width: `${(failed / total) * 100}%` }} />
                </i>
              </li>
            );
          })}
        </ul>
      ) : null}
      {progress && progress.failed.length > 0 ? (
        <>
          <h3>Failed</h3>
          <ul className="adm-check-panel__failed">
            {progress.failed.map((item) => (
              <li key={`${item.href} ${item.label}`}>
                <Link href={item.href} onClick={onNavigate}>
                  <span>
                    <strong>{item.label}</strong>
                    <small>{item.reason}</small>
                  </span>
                  <AdminIcon name="arrowRight" size={15} />
                </Link>
              </li>
            ))}
          </ul>
          {unlisted > 0 ? <p className="adm-check-panel__more">and {unlisted} more</p> : null}
        </>
      ) : null}
    </>
  );
}
