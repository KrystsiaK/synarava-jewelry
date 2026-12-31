"use client";

import Link from "next/link";

import { AdminIcon } from "@/components/synarava-cms";
import type { AdminProductListItem, AdminProductLocaleSignal } from "@/lib/admin/list-products-shared";
import type { CatalogConflictProductSignal, CatalogConflictSignals } from "@/lib/shopify/catalog-conflict-signals";
import { formatAdminDate, formatAdminDateTime } from "@/lib/format/admin-date";

const LOCALE_CODES = ["en", "pt", "ru", "es", "fr", "it", "de", "pl"] as const;

function localeToken(code: string): string {
  const value = code.toLowerCase();
  return (LOCALE_CODES as readonly string[]).includes(value) ? value : "other";
}

function localeFill(percent: number): "full" | "partial" | "empty" {
  if (percent >= 100) return "full";
  if (percent > 0) return "partial";
  return "empty";
}

function localeSyncIcon(locale: AdminProductLocaleSignal): "check" | "clock" | "warning" | null {
  if (locale.code === "en" || locale.syncStatus === "NOT_APPLICABLE" || locale.syncStatus == null) {
    return null;
  }
  if (locale.syncStatus === "FAILED" || locale.syncStatus === "CONFLICT") return "warning";
  if (locale.syncStatus === "PENDING") return "clock";
  if (locale.syncStatus === "SYNCED") return "check";
  return null;
}

/** Locale readiness is progress — never map incomplete copy to danger red. */
export function localeTone(locale: AdminProductLocaleSignal): string {
  if (locale.syncStatus === "FAILED") return "failed";
  if (locale.syncStatus === "CONFLICT") return "conflict";
  if (locale.syncStatus === "PENDING") return "pending";
  if (locale.complete && locale.reviewed !== false) return "ok";
  if (locale.complete && locale.reviewed === false) return "warn";
  if (locale.percent >= 60) return "progress";
  if (locale.percent > 0) return "partial";
  return "empty";
}

export function localeTooltip(locale: AdminProductLocaleSignal): string {
  const parts = [
    `${locale.label} (${locale.code.toUpperCase()})`,
    `${locale.percent}% of required fields filled`,
  ];
  if (locale.missing.length > 0) {
    parts.push(`Missing: ${locale.missing.slice(0, 4).join(", ")}${locale.missing.length > 4 ? "…" : ""}`);
  }
  if (locale.code !== "en" && locale.reviewed !== undefined) {
    parts.push(locale.reviewed ? "Marked reviewed" : "Not reviewed yet");
    if (locale.syncStatus && locale.syncStatus !== "NOT_APPLICABLE") {
      const syncLabel =
        locale.syncStatus === "SYNCED"
          ? "Synced with Shopify"
          : locale.syncStatus === "PENDING"
            ? "Shopify sync pending"
            : locale.syncStatus === "FAILED"
              ? "Shopify sync failed"
              : locale.syncStatus === "CONFLICT"
                ? "Shopify translation conflict"
                : locale.syncStatus;
      parts.push(syncLabel);
    }
  }
  return parts.join(" · ");
}

function conflictTooltip(signal: CatalogConflictProductSignal): string {
  const parts = [
    signal.shared ? "Shared commerce conflict" : null,
    ...signal.locales.map(
      (locale) => `${locale.name} (${locale.code.toUpperCase()}): ${locale.count} field${locale.count === 1 ? "" : "s"}`,
    ),
  ].filter(Boolean);
  return parts.length > 0 ? parts.join("; ") : "Shopify conflict detected";
}

function plural(count: number, singular: string, pluralWord: string) {
  return `${count} ${count === 1 ? singular : pluralWord}`;
}

export function catalogConflictStatusText(signals: CatalogConflictSignals): string {
  if (signals.state === "unknown") return "Conflict status unknown";
  if (signals.state === "failed") return "Last Shopify check failed or partial";
  const count = signals.totalCount;
  if (count === null) return "Conflict status unavailable";
  const unchecked = signals.uncheckedCount ?? 0;
  const uncheckedNote = unchecked > 0
    ? ` · ${plural(unchecked, "row", "rows")} not checked`
    : "";
  if (count === 0) {
    return unchecked > 0 ? `No conflicts${uncheckedNote}` : "No conflicts";
  }
  return `${plural(count, "conflict", "conflicts")}${uncheckedNote}`;
}

export function catalogConflictCheckedAt(signals: CatalogConflictSignals): string | null {
  return signals.checkedAt ? `Last full check ${formatAdminDateTime(signals.checkedAt)}` : null;
}

/** Language chips of a catalog card. Products and collections share them. */
export function ProductListSignals({
  product,
}: {
  product: Pick<AdminProductListItem, "locales">;
}) {
  return (
    <div
      className="adm-catalog-card__locales"
      role="list"
      data-wrap={product.locales.length > 6 ? "true" : "false"}
    >
      {product.locales.map((locale) => {
        const icon = localeSyncIcon(locale);
        const token = localeToken(locale.code);
        return (
          <span
            key={locale.code}
            role="listitem"
            className="adm-catalog-locale"
            data-fill={localeFill(locale.percent)}
            data-sync={locale.syncStatus ?? "NONE"}
            data-tone={localeTone(locale)}
            title={localeTooltip(locale)}
            aria-label={`${locale.label} translation ${locale.percent}%`}
            style={{
              ["--adm-locale-chip" as string]: `var(--adm-locale-${token})`,
              ["--adm-locale-chip-gradient" as string]: `var(--adm-locale-${token}-gradient)`,
            }}
          >
            <span className="adm-catalog-locale__code">{locale.code.toUpperCase()}</span>
            <span className="adm-catalog-locale__meta">
              {locale.percent}%
              {icon === "check" ? (
                <span data-icon="check"><AdminIcon name="checkCircle" size={12} /></span>
              ) : null}
              {icon === "clock" ? (
                <span data-icon="clock"><AdminIcon name="clock" size={12} /></span>
              ) : null}
              {icon === "warning" ? (
                <span data-icon="warning"><AdminIcon name="warning" size={12} /></span>
              ) : null}
            </span>
          </span>
        );
      })}
    </div>
  );
}

export function productConflictCount(signal: CatalogConflictProductSignal): number {
  if (signal.leafCount && signal.leafCount > 0) return signal.leafCount;
  return 1;
}

export function productConflictTooltip(signal: CatalogConflictProductSignal): string {
  return conflictTooltip(signal);
}

export function ProductListMetaLine({ product }: { product: AdminProductListItem }) {
  return (
    <p className="adm-catalog-card__meta">
      <span>{product.shopifyCategoryName ?? "No category"}</span>
      <Link href={`/admin/products/${product.id}`} className="adm-catalog-card__slug">
        /{product.slug}
      </Link>
    </p>
  );
}

export function ProductListDates({ product, live }: {
  product: { updatedAt: Date | string; publishedAt?: Date | string | null };
  /** Published now, even when the publish date was never recorded. */
  live: boolean;
}) {
  const updated = formatAdminDate(product.updatedAt);
  const published = product.publishedAt ? formatAdminDate(product.publishedAt) : null;

  return (
    <p className="adm-catalog-card__dates">
      Updated {updated}
      {published ? ` · Published ${published}` : live ? null : " · Not published"}
    </p>
  );
}
