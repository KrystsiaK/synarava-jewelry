"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { Pencil } from "lucide-react";

import { AdminStatusBadge, type AdminStatusBadgeTone } from "@/components/synarava-cms";

/**
 * A locale code as it appears in the admin — still whatever a caller passes
 * via `locales` (today, always the two below; no editor has real fields
 * for a third locale yet). Widened from a closed "EN" | "PT" union so a
 * form that does grow a third tab doesn't need to touch this file.
 */
export type AdminLocale = string;

export type AdminLocaleTab = { code: AdminLocale; label: string };

/** The only locale set any admin editor has real fields for today. Pass this until an editor has an actual third-locale panel to show. */
export const EN_PT_LOCALE_TABS: AdminLocaleTab[] = [
  { code: "EN", label: "English" },
  { code: "PT", label: "Português" },
];

export type AdminLocaleStatus = "SYNCED" | "PENDING" | "CONFLICT" | "FAILED" | "NOT_APPLICABLE";

function statusLabel(status: AdminLocaleStatus) {
  return status === "NOT_APPLICABLE" ? "LOCAL ONLY" : status;
}

/**
 * The language frame belongs to the tabs, not to one editor.
 * Product used to paint it on its own panel; pages, collections, and copy
 * editors share these tabs but had no frame, so the border never followed.
 * Stamp the nearest shell that actually contains the tabs: the locale
 * workspace, else the enclosing admin panel, else the form.
 */
function localeFrameHost(node: HTMLElement): HTMLElement | null {
  return (
    node.closest<HTMLElement>("[data-component='AdminLocaleWorkspace']")
    ?? node.closest<HTMLElement>(".adm-panel")
    ?? node.closest<HTMLElement>("form")
  );
}

function localeToken(locale: string): string {
  const code = locale.toLowerCase();
  if (code === "original" || code === "other") return code === "original" ? "original" : "other";
  return ["en", "pt", "ru", "es", "fr", "it", "de", "pl"].includes(code) ? code : "other";
}

function localeAccent(locale: string): string {
  return `var(--adm-locale-${localeToken(locale)})`;
}

function localeGradient(locale: string): string {
  return `var(--adm-locale-${localeToken(locale)}-gradient)`;
}

function paintLocaleFrame(host: HTMLElement, locale: string) {
  const accent = localeAccent(locale);
  host.classList.add("adm-locale-frame");
  host.dataset.locale = locale.toLowerCase();
  host.style.setProperty("--locale-tone-accent", accent);
  host.style.setProperty("--locale-tone-gradient", localeGradient(locale));
  host.style.setProperty("--locale-tone-border", `color-mix(in srgb, ${accent} 42%, var(--adm-border))`);
  host.style.setProperty("--locale-tone-bg", "var(--adm-panel)");
}

function clearLocaleFrame(host: HTMLElement) {
  host.classList.remove("adm-locale-frame");
  delete host.dataset.locale;
  host.style.removeProperty("--locale-tone-accent");
  host.style.removeProperty("--locale-tone-gradient");
  host.style.removeProperty("--locale-tone-border");
  host.style.removeProperty("--locale-tone-bg");
}

function tabLabel(locale: AdminLocaleTab): string {
  return locale.code.toLowerCase() === "original" ? "Original" : locale.code.toUpperCase();
}

function localeSyncTone(status: AdminLocaleStatus): AdminStatusBadgeTone {
  if (status === "SYNCED") return "published";
  if (status === "FAILED") return "error";
  if (status === "CONFLICT") return "conflict";
  if (status === "PENDING") return "pending";
  return "draft";
}

/**
 * Session-persisted active locale, scoped by `storageKey` so unrelated forms
 * (Product vs Collection vs Page) don't fight over the same tab. Falls back
 * silently if sessionStorage is unavailable (private browsing, SSR), and
 * ignores a stored value that isn't one of `locales` (e.g. a tab set shrank).
 */
function readStoredLocale(storageKey: string, locales: AdminLocaleTab[]): AdminLocale | null {
  try {
    const stored = sessionStorage.getItem(storageKey);
    return stored && locales.some((locale) => locale.code === stored) ? stored : null;
  } catch {
    return null;
  }
}

/**
 * The session-persisted locale + activation, usable on its own by forms
 * whose shared and localized fields are interleaved in the same layout
 * (e.g. the Product editor's commerce grid) and so can't adopt
 * `AdminLocaleWorkspace`'s three-slot (sharedHeader/en/pt) render shape
 * without an unrelated visual restructure. Those forms pair this with
 * `<AdminLocaleTabs>` and their own `hidden={active !== locales[0].code}` markup.
 */
export function useAdminActiveLocale(
  storageKey: string,
  locales: AdminLocaleTab[] = EN_PT_LOCALE_TABS,
  defaultLocale: AdminLocale = locales[0]?.code ?? "EN",
) {
  const scopedKey = `adm-locale:${storageKey}`;
  // Starts at defaultLocale on every render, server included, then syncs
  // from sessionStorage once mounted — sessionStorage doesn't exist during
  // SSR, so reading it in the initial state (the previous approach) made
  // the server's markup and the client's first paint disagree on which tab
  // is active whenever a visitor had picked a non-default tab before,
  // which is a hydration error, not just a mistimed default.
  const [active, setActive] = useState<AdminLocale>(defaultLocale);

  useEffect(() => {
    const stored = readStoredLocale(scopedKey, locales);
    // A one-time post-mount sync from sessionStorage, not a subscription —
    // there's no external-store "change" to react to here, just the SSR
    // render (which can't see sessionStorage) catching up to it once on
    // the client. That's exactly the documented exception to "don't
    // setState in an effect".
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (stored && stored !== defaultLocale) setActive(stored);
    // Only re-sync when the storage key itself changes (a different
    // record) — not on every `locales`/`defaultLocale` identity change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopedKey]);

  function select(locale: AdminLocale) {
    setActive(locale);
    try {
      sessionStorage.setItem(scopedKey, locale);
    } catch {
      // best-effort only
    }
  }

  return [active, select] as const;
}

export type AdminLocaleTabsProps = {
  /** Translation readiness per locale code (0-100): number and a bar in the locale color. */
  progress?: Readonly<Record<string, number>>;
  active: AdminLocale;
  onSelect: (locale: AdminLocale) => void;
  /** Which locales to render as tabs. Defaults to the EN/PT pair every editor has fields for today. */
  locales?: AdminLocaleTab[];
  /** Sync/readiness status shown next to the tabs (Shopify push/pull state). The source locale has no sync status. */
  ptStatus?: AdminLocaleStatus;
  /**
   * Trailing slot for entity-scoped controls (e.g. product conflict entry).
   * Callers close over the active locale; this file stays free of product imports.
   */
  trailing?: ReactNode;
  /** Content rendered once, sharing the sticky band with the tabs (e.g. a commerce-core banner). */
  sharedHeader?: ReactNode;
  /** ids for the panels this tab strip controls, so aria-controls/aria-labelledby line up when a caller renders its own panels instead of using AdminLocaleWorkspace. */
  tabId?: (locale: AdminLocale) => string;
  panelId?: (locale: AdminLocale) => string;
  /** Locale codes with unsaved edits — shows a dirty marker on that tab. */
  dirtyLocales?: ReadonlySet<string> | readonly string[];
  /** Locale codes with no translation yet. Muted until selected or drafted. */
  emptyLocales?: ReadonlySet<string> | readonly string[];
  /**
   * Locale shells that should show a commerce conflict mark.
   * Base/shared conflicts mark EN only; locale-only copy marks that code.
   * Presence (not in Shopify) marks every contentful locale.
   */
  conflictLocales?: ReadonlySet<string> | readonly string[];
  /** Override conflict pip title/aria-label (e.g. presence → "Not in Shopify yet"). */
  conflictHint?: string;
  /**
   * Nest inside a parent locale shell (product editor). Drops default sticky
   * chrome. Prefer wrapping with `AdminPanel.Header sticky` so the band occupies
   * the panel radius (`top: stickyAbove - radius`) instead of sitting below it.
   */
  embedded?: boolean;
  /**
   * @deprecated Prefer `AdminPanel.Header sticky`. Legacy: stick under workspace
   * with `top: workspaceHeight - panelRadius`.
   */
  stacked?: boolean;
};

/**
 * The sticky locale tab strip on its own, for forms whose shared and
 * localized fields are interleaved in one layout (see `useAdminActiveLocale`
 * above) and so render their own panels/`hidden` markup instead of using
 * `AdminLocaleWorkspace`'s three-slot shape.
 */
export function AdminLocaleTabs({
  active,
  onSelect,
  locales = EN_PT_LOCALE_TABS,
  ptStatus,
  trailing,
  sharedHeader,
  tabId,
  panelId,
  dirtyLocales,
  emptyLocales,
  conflictLocales,
  conflictHint,
  embedded = false,
  stacked = false,
  progress,
}: AdminLocaleTabsProps) {
  const tabRefs = useRef<Record<AdminLocale, HTMLButtonElement | null>>({});
  const rootRef = useRef<HTMLDivElement>(null);
  const fallbackId = useId();

  useLayoutEffect(() => {
    const node = rootRef.current;
    const host = node ? localeFrameHost(node) : null;
    if (!host) return;
    paintLocaleFrame(host, active);
    return () => clearLocaleFrame(host);
  }, [active]);
  const idFor = tabId ?? ((locale: AdminLocale) => `${fallbackId}-tab-${locale}`);
  const panelIdFor = panelId;
  const dirtySet = dirtyLocales instanceof Set
    ? dirtyLocales
    : new Set(dirtyLocales ?? []);
  const emptySet = emptyLocales instanceof Set
    ? emptyLocales
    : new Set(emptyLocales ?? []);
  const conflictSet = conflictLocales instanceof Set
    ? conflictLocales
    : new Set(conflictLocales ?? []);

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const lastIndex = locales.length - 1;
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = index === lastIndex ? 0 : index + 1;
    else if (event.key === "ArrowLeft") nextIndex = index === 0 ? lastIndex : index - 1;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = lastIndex;
    if (nextIndex === null) return;

    event.preventDefault();
    const next = locales[nextIndex];
    onSelect(next.code);
    tabRefs.current[next.code]?.focus();
  }

  return (
    <div
      ref={rootRef}
      className={[
        "adm-locale-workspace-header",
        embedded ? "adm-locale-workspace-header--embedded" : "adm-band",
        stacked ? "adm-locale-workspace-header--stacked" : "",
      ].filter(Boolean).join(" ")}
    >
      {sharedHeader}
      <div
        role="tablist"
        aria-label="Content language"
        className={`flex w-full flex-wrap items-center gap-1.5 ${embedded ? "" : "pb-adm-band-y"}`}
      >
        <span className="adm-section-tag mr-1">LOCALE /</span>
        <div className="adm-locale-tabs">
        {locales.map((locale, index) => (
          <button
            key={locale.code}
            ref={(node) => { tabRefs.current[locale.code] = node; }}
            type="button"
            role="tab"
            id={idFor(locale.code)}
            aria-controls={panelIdFor?.(locale.code)}
            aria-selected={active === locale.code}
            aria-label={
              dirtySet.has(locale.code)
                ? `${locale.label}, Unsaved changes`
                : emptySet.has(locale.code)
                  ? `${locale.label}, Not translated yet`
                  : locale.label
            }
            tabIndex={active === locale.code ? 0 : -1}
            onClick={() => onSelect(locale.code)}
            onKeyDown={(event) => onTabKeyDown(event, index)}
            data-locale={locale.code.toLowerCase()}
            style={{
              ["--adm-locale-chip" as string]: localeAccent(locale.code),
              ["--adm-locale-chip-gradient" as string]: localeGradient(locale.code),
            }}
            data-active={active === locale.code ? "true" : undefined}
            data-dirty={dirtySet.has(locale.code) ? "true" : undefined}
            data-empty={emptySet.has(locale.code) && active !== locale.code && !dirtySet.has(locale.code) ? "true" : undefined}
            data-conflict={conflictSet.has(locale.code) ? "true" : undefined}
            className="adm-locale-tab"
          >
            {tabLabel(locale)}
            {progress?.[locale.code] != null ? (
              <span
                className="adm-locale-tab__progress"
                aria-hidden="true"
                title={`${progress[locale.code]}% of required fields filled`}
                style={{ ["--adm-locale-progress" as string]: `${progress[locale.code]}%` }}
              >
                {progress[locale.code]}%
              </span>
            ) : null}
            {dirtySet.has(locale.code) ? (
              <Pencil
                className="adm-locale-tab__pencil"
                size={13}
                strokeWidth={2.25}
                aria-hidden="true"
              />
            ) : null}
            {conflictSet.has(locale.code) ? (
              <span className="adm-locale-tab__marks">
                <span
                  className="adm-locale-tab__pip"
                  data-tone="conflict"
                  title={conflictHint ?? "Shopify conflict"}
                  aria-label={conflictHint ?? "Shopify conflict"}
                />
              </span>
            ) : null}
          </button>
        ))}
        </div>
        {ptStatus ? (
          <AdminStatusBadge
            tone={localeSyncTone(ptStatus)}
            className={trailing ? undefined : "ml-auto"}
            role="status"
            aria-live="polite"
          >
            SHOPIFY: {statusLabel(ptStatus)}
          </AdminStatusBadge>
        ) : null}
        {trailing ? <div className="ml-auto flex items-center gap-2">{trailing}</div> : null}
      </div>
    </div>
  );
}

export type AdminLocaleWorkspaceProps = {
  /** Distinguishes this form's remembered tab from others on the same admin session, e.g. "product", "collection:cmxyz". */
  storageKey: string;
  /** Which locale's panel should render first if nothing is remembered yet. */
  defaultLocale?: AdminLocale;
  /** Locale to force-open, e.g. the locale of the first validation error. Takes priority over the remembered tab. */
  forceLocale?: AdminLocale;
  /** Sync/readiness status shown on the translation tab (Shopify push/pull state). The source locale has no sync status. */
  ptStatus?: AdminLocaleStatus;
  /** Content rendered once, above the tabs, shared between locales (e.g. media, relations, commerce fields that don't localize). */
  sharedHeader?: ReactNode;
  en: ReactNode;
  pt: ReactNode;
  /** Called whenever the active tab changes, e.g. so a parent can hide/show shared fields that only make sense for one locale. */
  onLocaleChange?: (locale: AdminLocale) => void;
};

/**
 * Sticky EN/PT tab header + panels, for a form whose shared fields are
 * cleanly separable from its localized ones. Both panels always render (as
 * `hidden`, not unmounted) so uncontrolled inputs keep their value and any
 * shared controlled draft state survives switching tabs — see
 * docs/history/2026-09-en-pt-translation-plan.md "Скрытие panel не размонтирует uncontrolled inputs".
 *
 * Still EN/PT-only (named `en`/`pt` props, not a locale-keyed map) — no
 * caller has a third panel to render yet. `AdminLocaleTabs` above is the
 * part that's locale-count-generic; this wrapper covers the one shape
 * every current caller actually needs.
 *
 * A form whose shared and localized fields are interleaved in one layout
 * (Product's commerce grid) can't adopt this three-slot shape without an
 * unrelated visual restructure — use `useAdminActiveLocale` + `AdminLocaleTabs`
 * directly instead, and keep its own `hidden={active !== "EN"}` markup.
 */
export function AdminLocaleWorkspace({
  storageKey,
  defaultLocale = "EN",
  forceLocale,
  ptStatus,
  sharedHeader,
  en,
  pt,
  onLocaleChange,
}: AdminLocaleWorkspaceProps) {
  const [active, select] = useAdminActiveLocale(storageKey, EN_PT_LOCALE_TABS, defaultLocale);
  const tablistId = useId();

  useEffect(() => {
    if (forceLocale) select(forceLocale);
    // Only react to forceLocale changing (e.g. a new validation pass) — not to `select` identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forceLocale]);

  function activate(locale: AdminLocale) {
    select(locale);
    onLocaleChange?.(locale);
  }

  return (
    <div data-component="AdminLocaleWorkspace">
      <AdminLocaleTabs
        active={active}
        onSelect={activate}
        ptStatus={ptStatus}
        sharedHeader={sharedHeader}
        tabId={(locale) => `${tablistId}-tab-${locale}`}
        panelId={(locale) => `${tablistId}-panel-${locale}`}
      />

      <div
        role="tabpanel"
        id={`${tablistId}-panel-EN`}
        aria-labelledby={`${tablistId}-tab-EN`}
        hidden={active !== "EN"}
      >
        {en}
      </div>
      <div
        role="tabpanel"
        id={`${tablistId}-panel-PT`}
        aria-labelledby={`${tablistId}-tab-PT`}
        hidden={active !== "PT"}
      >
        {pt}
      </div>
    </div>
  );
}
