"use client";

import {
  useEffect,
  useState,
  useReducer,
  useSyncExternalStore,
  type MouseEvent as ReactMouseEvent,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { AdminIcon } from "@/components/admin/shared/admin-icons";
import {
  adminHrefUnder,
  resolveAdminNavItemSignal,
  resolveAdminNavSignal,
  splitAdminHref,
  type AdminNavBadgeConfig,
  type AdminNavChildConfig,
  type AdminNavItemConfig,
} from "@/components/admin/shared/admin-nav-config";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/ui";

function subscribeToHash(onStoreChange: () => void) {
  window.addEventListener("hashchange", onStoreChange);
  return () => window.removeEventListener("hashchange", onStoreChange);
}

function readLocationHash() {
  return window.location.hash.replace(/^#/, "");
}

function useLocationHash() {
  return useSyncExternalStore(subscribeToHash, readLocationHash, () => "");
}

function AdminNavBadge({ badge, section }: { badge: AdminNavBadgeConfig; section: string }) {
  const { kind, count } = badge;
  const label = kind === "count"
    ? `${count} pending review${count === 1 ? "" : "s"}`
    : `${count} Shopify conflict${count === 1 ? "" : "s"} in ${section}`;

  return (
    <span className="adm-nav-badge" data-kind={kind} role="img" aria-label={label} title={label}>
      {kind === "sync" ? <AdminIcon name="arrowsLeftRight" size={12} /> : null}
      {count > 99 ? "99+" : count}
      {kind === "count" ? " new" : null}
    </span>
  );
}

/** Marks a place with Shopify conflicts where no count is known. */
function AdminNavSyncDot() {
  return <span className="adm-nav-dot" data-signal="sync" aria-hidden="true" title="Shopify conflicts" />;
}

function AdminNavLabel({ label }: { label: string }) {
  const text = <span className="adm-nav-label">{label}</span>;

  if (label.length < 22) return text;

  return (
    <Tooltip content={label} side="right" delay={280} maxWidth={240}>
      {text}
    </Tooltip>
  );
}

function scrollToHashTarget(hash: string) {
  if (!hash || typeof document === "undefined") return;
  const el = document.getElementById(hash);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}

function childIsActive(
  child: AdminNavChildConfig,
  pathname: string,
  hash: string,
): boolean {
  const { pathname: childPath, hash: childHash } = splitAdminHref(child.href);
  if (pathname !== childPath) return false;
  if (!childHash) return true;
  return hash === childHash;
}

function itemIsActive(item: AdminNavItemConfig, pathname: string, hash: string): boolean {
  if (item.children?.some((child) => childIsActive(child, pathname, hash))) {
    return false;
  }
  return adminHrefUnder(item.href, pathname, item.exact);
}

function itemRouteWantsOpen(item: AdminNavItemConfig, pathname: string, hash: string): boolean {
  if (!item.children?.length) return false;
  if (adminHrefUnder(item.href, pathname, item.exact)) return true;
  return item.children.some((child) => childIsActive(child, pathname, hash));
}

function activeChildBeyondPreview(
  item: AdminNavItemConfig,
  pathname: string,
  hash: string,
): boolean {
  const children = item.children ?? [];
  const limit = item.childPreviewLimit ?? 8;
  const activeIndex = children.findIndex((child) => childIsActive(child, pathname, hash));
  return activeIndex >= limit;
}

export type AdminNavTreeProps = {
  items: AdminNavItemConfig[];
  syncNavHrefs?: string[];
  onNavigate?: () => void;
  className?: string;
};

/**
 * Config-driven admin sidebar tree.
 * Expansion follows the router (pathname + hash); deep links open the matching branch
 * and reveal an active child past the “Show more” fold.
 */
export function AdminNavTree({
  items,
  syncNavHrefs = [],
  onNavigate,
  className,
}: AdminNavTreeProps) {
  const pathname = usePathname();
  const hash = useLocationHash();
  const syncHrefSet = new Set(syncNavHrefs);
  const routeKey = `${pathname}#${hash}`;

  // User-expanded branches beyond the route.
  const [manualOpen, setManualOpen] = useState<ReadonlySet<string>>(() => new Set());
  // User-collapsed branches that the route would otherwise keep open (clears on URL change).
  const [manualClosed, setManualClosed] = useState<ReadonlySet<string>>(() => new Set());
  const [manualRevealed, setManualRevealed] = useState<ReadonlySet<string>>(() => new Set());
  const [navRouteKey, setNavRouteKey] = useState(routeKey);

  // Deep-link sync: URL wins — reset manual open/close when the route changes
  // (React “adjusting state when a prop changes” — no setState-in-effect).
  if (routeKey !== navRouteKey) {
    setNavRouteKey(routeKey);
    setManualOpen(new Set());
    setManualClosed(new Set());
    setManualRevealed(new Set());
  }

  // Route-driven reveal of overflow children, unioned with user “Show more”.
  const revealed = new Set(manualRevealed);
  for (const item of items) {
    if (activeChildBeyondPreview(item, pathname, hash)) {
      revealed.add(item.id);
    }
  }

  // A client-side route change moves the hash without a hashchange event: read it again.
  const [, refreshHash] = useReducer((count: number) => count + 1, 0);
  useEffect(() => {
    const frame = window.requestAnimationFrame(refreshHash);
    return () => window.cancelAnimationFrame(frame);
  }, [pathname]);

  // Same-document hash landing: scroll after paint (DOM only, no React state).
  useEffect(() => {
    if (!hash) return;
    const frame = window.requestAnimationFrame(() => scrollToHashTarget(hash));
    return () => window.cancelAnimationFrame(frame);
  }, [pathname, hash]);

  const groups: { name?: string; items: AdminNavItemConfig[] }[] = [];
  for (const item of items) {
    const last = groups.at(-1);
    if (last && last.name === item.group) last.items.push(item);
    else groups.push({ name: item.group, items: [item] });
  }

  function isOpen(item: AdminNavItemConfig) {
    if (manualClosed.has(item.id)) return false;
    if (itemRouteWantsOpen(item, pathname, hash)) return true;
    return manualOpen.has(item.id);
  }

  function toggleOpen(item: AdminNavItemConfig) {
    const currentlyOpen = isOpen(item);
    const routeWants = itemRouteWantsOpen(item, pathname, hash);

    if (currentlyOpen) {
      if (routeWants) {
        setManualClosed((current) => new Set(current).add(item.id));
      }
      setManualOpen((current) => {
        const next = new Set(current);
        next.delete(item.id);
        return next;
      });
      return;
    }

    setManualClosed((current) => {
      const next = new Set(current);
      next.delete(item.id);
      return next;
    });
    setManualOpen((current) => new Set(current).add(item.id));
  }

  function handleHashLinkClick(
    event: ReactMouseEvent<HTMLAnchorElement>,
    href: string,
  ) {
    const { pathname: targetPath, hash: targetHash } = splitAdminHref(href);
    if (!targetHash) return;
    if (pathname !== targetPath) return;

    event.preventDefault();
    const next = `#${targetHash}`;
    if (window.location.hash !== next) {
      window.history.pushState(null, "", `${targetPath}${next}`);
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    }
    scrollToHashTarget(targetHash);
  }

  return (
    <nav
      data-component="AdminNavTree"
      className={cn("adm-nav-tree", className)}
      aria-label="Admin"
    >
      {groups.map((group) => (
        <ul key={group.name ?? "top"} className="adm-nav-tree__list" aria-label={group.name}>
          {group.name ? <li className="adm-nav-group" aria-hidden="true">{group.name}</li> : null}
          {group.items.map((item) => {
            const hasChildren = Boolean(item.children?.length);
            const open = hasChildren && isOpen(item);
            const active = itemIsActive(item, pathname, hash);
            const signal = resolveAdminNavItemSignal(item, syncHrefSet);
            const within = Boolean(item.children?.some((child) => childIsActive(child, pathname, hash)));
            const panelId = `adm-nav-panel-${item.id}`;
            const limit = item.childPreviewLimit ?? 8;
            const children = item.children ?? [];
            const showAll = revealed.has(item.id);
            const visibleChildren = showAll ? children : children.slice(0, limit);
            const hiddenCount = Math.max(0, children.length - visibleChildren.length);

            return (
              <li key={item.id} className="adm-nav-tree__item" data-open={open ? "true" : undefined}>
                <div className="adm-nav-tree__row">
                  <Link
                    href={item.href}
                    data-active={active ? "true" : undefined}
                    data-within={within ? "true" : undefined}
                    aria-current={active ? "page" : undefined}
                    className="adm-nav-item"
                    onClick={onNavigate}
                  >
                    <span className="adm-nav-icon"><AdminIcon name={item.icon} size={18} /></span>
                    <AdminNavLabel label={item.label} />
                    {item.badge ? (
                      <AdminNavBadge badge={item.badge} section={item.label} />
                    ) : signal ? (
                      <AdminNavSyncDot />
                    ) : item.showChildCount && hasChildren && !open ? (
                      <span className="adm-nav-count" role="img" aria-label={`${children.length} items`}>{children.length}</span>
                    ) : null}
                  </Link>

                  {hasChildren ? (
                    <button
                      type="button"
                      className="adm-nav-tree__toggle"
                      aria-expanded={open}
                      aria-controls={panelId}
                      aria-label={open ? `Collapse ${item.label}` : `Expand ${item.label}`}
                      onClick={() => toggleOpen(item)}
                      data-open={open ? "true" : undefined}
                    >
                      <AdminIcon name="caretDown" size={13} />
                    </button>
                  ) : null}
                </div>

                {hasChildren ? (
                  <div
                    id={panelId}
                    className="adm-nav-tree__panel"
                    role="group"
                    aria-label={`${item.label} items`}
                    hidden={!open}
                  >
                    <ul className="adm-nav-tree__children">
                      {visibleChildren.map((child) => {
                        const childActive = childIsActive(child, pathname, hash);
                        const childSignal = resolveAdminNavSignal(
                          child.href,
                          syncHrefSet,
                        );
                        return (
                          <li key={child.id}>
                            <Link
                              href={child.href}
                              data-active={childActive ? "true" : undefined}
                              aria-current={childActive ? "page" : undefined}
                              className="adm-nav-item adm-nav-item--child"
                              onClick={(event) => {
                                handleHashLinkClick(event, child.href);
                                onNavigate?.();
                              }}
                            >
                              <AdminNavLabel label={child.label} />
                              {childSignal ? <AdminNavSyncDot /> : null}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>

                    {hiddenCount > 0 ? (
                      <button
                        type="button"
                        className="adm-nav-tree__more"
                        onClick={() =>
                          setManualRevealed((current) => new Set(current).add(item.id))
                        }
                      >
                        Show {hiddenCount} more
                      </button>
                    ) : null}

                    {showAll && children.length > limit ? (
                      <button
                        type="button"
                        className="adm-nav-tree__more"
                        onClick={() =>
                          setManualRevealed((current) => {
                            const next = new Set(current);
                            next.delete(item.id);
                            return next;
                          })
                        }
                      >
                        Show less
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ))}
    </nav>
  );
}
