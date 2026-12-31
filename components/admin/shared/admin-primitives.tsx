"use client";

import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Menu, X } from "lucide-react";
import {
  buildAdminNavItems,
  type AdminNavPageRef,
  type AdminNavSyncCounts,
} from "@/components/admin/shared/admin-nav-config";
import { AdminIcon } from "@/components/admin/shared/admin-icons";
import { AdminNavTree } from "@/components/admin/shared/admin-nav-tree";
import { ThemeToggle } from "@/components/theme/theme-toggle";

export type { AdminNavPageRef, AdminNavSyncCounts };

export function AdminThemeShell() {
  useEffect(() => {
    const body = document.body;
    body.classList.add("admin-mode");
    return () => {
      body.classList.remove("admin-mode");
    };
  }, []);
  return null;
}

export function AdminThemeToggle() {
  return (
    <div data-component="AdminThemeToggle" className="admin-theme-toggle">
      <ThemeToggle compact />
    </div>
  );
}

export function AdminSmartTopbar({ children }: { children: ReactNode }) {
  const [hasScrolled, setHasScrolled] = useState(false);

  useEffect(() => {
    let frame = 0;

    function updateTopbar() {
      setHasScrolled(window.scrollY > 16);
      frame = 0;
    }

    function handleScroll() {
      if (frame) return;
      frame = window.requestAnimationFrame(updateTopbar);
    }

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  return (
    <div data-component="AdminSmartTopbar"
      className="adm-topbar adm-band shrink-0 flex items-center justify-between gap-4 border-b"
      data-scrolled={hasScrolled ? "true" : "false"}
    >
      {children}
    </div>
  );
}

export function AdminNav({
  pages = [],
  syncCount = 0,
  syncCounts,
  syncNavHrefs = [],
  pendingReviewsCount = 0,
  onNavigate,
}: {
  pages?: AdminNavPageRef[];
  /** @deprecated Prefer `syncCounts` — total only, no per-section badges. */
  syncCount?: number;
  syncCounts?: Partial<AdminNavSyncCounts>;
  syncNavHrefs?: string[];
  pendingReviewsCount?: number;
  onNavigate?: () => void;
}) {
  const items = useMemo(
    () => buildAdminNavItems({ pages, syncCount, syncCounts, pendingReviewsCount }),
    [pages, syncCount, syncCounts, pendingReviewsCount],
  );

  return (
    <AdminNavTree
      items={items}
      syncNavHrefs={syncNavHrefs}
      onNavigate={onNavigate}
    />
  );
}

/** Pinned under the menu, on the desktop rail and in the phone drawer. */
export function AdminMenuFooter({ logout }: { logout: ReactNode }) {
  return (
    <div className="adm-menu-footer">
      <a href="/shop" target="_blank" rel="noopener noreferrer" className="adm-menu-footer__action">
        <AdminIcon name="arrowSquareOut" size={17} />
        View site
      </a>
      {logout}
    </div>
  );
}

export function AdminMobileMenu({
  footer,
  pages = [],
  syncCount = 0,
  syncCounts,
  syncNavHrefs = [],
  pendingReviewsCount = 0,
}: {
  footer?: ReactNode;
  pages?: AdminNavPageRef[];
  /** @deprecated Prefer `syncCounts`. */
  syncCount?: number;
  syncCounts?: Partial<AdminNavSyncCounts>;
  syncNavHrefs?: string[];
  pendingReviewsCount?: number;
}) {
  const [open, setOpen] = useState(false);
  const portalTarget = typeof document === "undefined"
    ? null
    : document.querySelector<HTMLElement>(".admin-terminal") ?? document.body;

  useEffect(() => {
    if (!open) return;
    const body = document.body;
    const root = document.documentElement;
    const previousBodyOverflow = body.style.overflow;
    const previousRootOverflow = root.style.overflow;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    body.style.overflow = "hidden";
    root.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      body.style.overflow = previousBodyOverflow;
      root.style.overflow = previousRootOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 768) {
        setOpen(false);
      }
    };

    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return (
    <>
      <button
        type="button"
        className="adm-menu-btn adm-mobile-menu-trigger hidden"
        aria-label={open ? "Close admin menu" : "Open admin menu"}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        {open ? <X size={18} strokeWidth={1.8} /> : <Menu size={18} strokeWidth={1.8} />}
      </button>

      {open && portalTarget ? createPortal(
        <div className="adm-menu-overlay xl:hidden" role="presentation" onMouseDown={() => setOpen(false)}>
          <aside
            className="adm-menu-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Admin navigation"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="adm-menu-drawer__header">
              <p>Menu</p>
              <button
                type="button"
                className="adm-menu-drawer__close"
                aria-label="Close admin menu"
                onClick={() => setOpen(false)}
              >
                <AdminIcon name="x" size={18} />
              </button>
            </div>

            <div className="admin-sidebar-scroll">
              <AdminNav
                pages={pages}
                syncCount={syncCount}
                syncCounts={syncCounts}
                syncNavHrefs={syncNavHrefs}
                pendingReviewsCount={pendingReviewsCount}
                onNavigate={() => setOpen(false)}
              />
            </div>

            {footer ? <div className="admin-sidebar-footer">{footer}</div> : null}
          </aside>
        </div>,
        portalTarget,
      ) : null}
    </>
  );
}
