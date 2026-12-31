import { describe, expect, it } from "vitest";

import {
  adminHrefMatches,
  adminHrefUnder,
  buildAdminNavItems,
  pageSlugFromAdminHref,
  resolveAdminNavItemSignal,
  resolveAdminNavSignal,
  syncDifferenceToNavHref,
} from "@/components/admin/shared/admin-nav-config";
import {
  ADMIN_SHARED_ANNOUNCEMENT_BAR_ID,
  ADMIN_SHARED_PATH,
  adminSharedHref,
} from "@/components/admin/shared/admin-paths";
import { emptySyncResult, selectAdminNavSyncCounts } from "@/lib/sync";

describe("admin-nav-config", () => {
  it("matches path and hash for deep links", () => {
    expect(adminHrefMatches(ADMIN_SHARED_PATH, adminSharedHref("copy-header-main"))).toBe(true);
    expect(
      adminHrefMatches(adminSharedHref("copy-header-main"), adminSharedHref("copy-footer-brand")),
    ).toBe(false);
    expect(adminHrefMatches("/admin/pages/home", "/admin/pages/home")).toBe(true);
  });

  it("detects path ancestry for expansion", () => {
    expect(adminHrefUnder("/admin/pages", "/admin/pages/home")).toBe(true);
    expect(adminHrefUnder("/admin", "/admin/pages", true)).toBe(false);
    expect(adminHrefUnder("/admin", "/admin", true)).toBe(true);
    expect(adminHrefUnder("/admin/products", "/admin/products/abc")).toBe(true);
  });

  it("reads page slugs from admin hrefs", () => {
    expect(pageSlugFromAdminHref("/admin/pages/care")).toBe("care");
    expect(pageSlugFromAdminHref("/admin/pages/new")).toBeNull();
    expect(pageSlugFromAdminHref("/en/home")).toBe("home");
  });

  it("builds Pages + Shared trees and leaves Catalog flat", () => {
    const items = buildAdminNavItems({
      pages: [
        { slug: "home", title: "Home" },
        { slug: "about", title: "About" },
      ],
      syncCounts: {
        products: 5,
        collections: 1,
        pages: 2,
        settings: 1,
        total: 9,
      },
    });

    const pages = items.find((item) => item.id === "pages");
    const shared = items.find((item) => item.id === "shared");
    const commerce = items.find((item) => item.id === "commerce");
    const catalog = items.find((item) => item.id === "products");
    const collections = items.find((item) => item.id === "collections");
    const problems = items.find((item) => item.id === "issues");
    const translations = items.find((item) => item.id === "translations");
    const infrastructure = items.find((item) => item.id === "infrastructure");
    const help = items.find((item) => item.id === "help");

    expect(pages?.children).toHaveLength(2);
    expect(pages?.children?.[0]).toMatchObject({ href: "/admin/pages/home", label: "Home" });
    expect(pages?.badge).toEqual({ kind: "sync", count: 2 });
    expect(shared).toMatchObject({ href: ADMIN_SHARED_PATH, label: "Shared" });
    expect(shared?.children?.map((child) => child.label)).toEqual([
      "Announcement bar",
      "Header",
      "Footer",
      "Home",
      "Cookies",
      "Contact",
      "Review texts",
      "Taxonomy",
      "SKU policy",
    ]);
    expect(shared?.children?.[0]?.href).toBe(adminSharedHref(ADMIN_SHARED_ANNOUNCEMENT_BAR_ID));
    expect(shared?.badge).toEqual({ kind: "sync", count: 1 });
    expect(commerce).toMatchObject({ href: "/admin/commerce", label: "Cart & account" });
    const customerAccount = items.find((item) => item.id === "customer-account");
    expect(customerAccount).toMatchObject({ href: "/admin/customer-account", label: "Customer account" });
    expect(customerAccount?.children?.map((child) => child.label)).toEqual([
      "Frame",
      "Overview",
      "Wishlist",
      "Orders",
      "Reviews",
      "Addresses",
      "Sign-in",
      "Returns",
    ]);
    expect(commerce?.children?.some((child) => child.href.includes("#commerce-cart"))).toBe(true);
    expect(commerce?.badge).toBeUndefined();
    expect(catalog?.children).toBeUndefined();
    expect(catalog?.badge).toEqual({ kind: "sync", count: 5 });
    expect(collections?.badge).toEqual({ kind: "sync", count: 1 });
    expect(problems).toBeUndefined();
    const reviews = items.find((item) => item.id === "reviews");
    expect(reviews).toMatchObject({ href: "/admin/reviews", label: "Reviews" });
    expect(reviews?.badge).toBeUndefined();
    expect(items.find((item) => item.id === "marketing")).toMatchObject({
      href: "/admin/marketing",
      label: "Marketing",
    });
    expect(translations).toMatchObject({ label: "Translations" });
    expect(translations?.badge).toBeUndefined();
    expect(infrastructure).toMatchObject({ href: "/admin/infrastructure", label: "Infrastructure" });
    expect(help).toMatchObject({ href: "/admin/help", label: "Help" });
    expect(items.at(-1)?.id).toBe("help");
  });

  it("keeps each group together, so its heading shows once", () => {
    const groups = buildAdminNavItems().map((item) => item.group);
    const headings = groups.filter((group, index) => group !== groups[index - 1]);
    expect(headings).toEqual(["Shop", "Site", "System"]);
  });

  it("does not put a hub badge on Translations when only syncCount total is passed", () => {
    const items = buildAdminNavItems({ syncCount: 4 });
    expect(items.find((item) => item.id === "translations")?.badge).toBeUndefined();
    expect(items.find((item) => item.id === "products")?.badge).toBeUndefined();
  });

  it("shows a count badge for pending local reviews", () => {
    const items = buildAdminNavItems({ pendingReviewsCount: 3 });
    expect(items.find((item) => item.id === "reviews")?.badge).toEqual({
      kind: "count",
      count: 3,
    });
  });

  it("tallies sync differences per sidebar section via selectAdminNavSyncCounts", () => {
    expect(
      selectAdminNavSyncCounts(emptySyncResult({
        state: "ready",
        leaves: [
          { id: "1", resourceType: "PRODUCT", resourceId: "p1", kind: "commerce", locale: null, fieldKey: "a", label: "A", synaravaValue: "", shopifyValue: "", allowedDirections: [], blockedReason: null, sourceId: null, path: null },
          { id: "2", resourceType: "PRODUCT", resourceId: "p2", kind: "commerce", locale: null, fieldKey: "b", label: "B", synaravaValue: "", shopifyValue: "", allowedDirections: [], blockedReason: null, sourceId: null, path: null },
          { id: "3", resourceType: "COLLECTION", resourceId: "c1", kind: "commerce", locale: null, fieldKey: "c", label: "C", synaravaValue: "", shopifyValue: "", allowedDirections: [], blockedReason: null, sourceId: null, path: null },
          { id: "4", resourceType: "PAGE", resourceId: "pg1", kind: "translation", locale: null, fieldKey: "d", label: "D", synaravaValue: "", shopifyValue: "", allowedDirections: [], blockedReason: null, sourceId: null, path: null },
          { id: "5", resourceType: "STOREFRONT_COPY", resourceId: "s1", kind: "translation", locale: null, fieldKey: "e", label: "E", synaravaValue: "", shopifyValue: "", allowedDirections: [], blockedReason: null, sourceId: null, path: null },
        ],
      })),
    ).toEqual({
      products: 2,
      collections: 1,
      pages: 1,
      settings: 1,
      total: 5,
    });
  });

  it("maps sync differences to nav hrefs", () => {
    const pages = new Map([["page-1", "care"]]);
    expect(
      syncDifferenceToNavHref({ rootEntityType: "PRODUCT", rootEntityId: "p1" }, pages),
    ).toBe("/admin/products");
    expect(
      syncDifferenceToNavHref({ rootEntityType: "PAGE", rootEntityId: "page-1" }, pages),
    ).toBe("/admin/pages/care");
    expect(
      syncDifferenceToNavHref({ rootEntityType: "PAGE", rootEntityId: "missing" }, pages),
    ).toBe("/admin/pages");
    expect(
      syncDifferenceToNavHref({ rootEntityType: "STOREFRONT_COPY", rootEntityId: "s1" }, pages),
    ).toBe(ADMIN_SHARED_PATH);
  });

  it("bubbles child sync signals to the parent", () => {
    const items = buildAdminNavItems({
      pages: [{ slug: "care", title: "Care" }],
    });
    const pages = items.find((item) => item.id === "pages")!;
    const syncHrefs = new Set(["/admin/pages/care"]);

    expect(resolveAdminNavSignal("/admin/pages/care", syncHrefs)).toBe("sync");
    expect(resolveAdminNavItemSignal(pages, syncHrefs)).toBe("sync");
    expect(resolveAdminNavItemSignal(pages, new Set())).toBeUndefined();
  });
});
