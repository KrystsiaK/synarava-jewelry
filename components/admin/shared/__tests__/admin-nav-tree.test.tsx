import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const pathnameState = vi.hoisted(() => ({ value: "/admin" }));

vi.mock("next/navigation", () => ({
  usePathname: () => pathnameState.value,
}));

import { buildAdminNavItems } from "@/components/admin/shared/admin-nav-config";
import { AdminNavTree } from "@/components/admin/shared/admin-nav-tree";

const manyPages = Array.from({ length: 12 }, (_, index) => ({
  slug: `page-${index + 1}`,
  title: `Page ${index + 1}`,
}));

describe("AdminNavTree", () => {
  beforeEach(() => {
    pathnameState.value = "/admin";
    window.history.replaceState(null, "", "/admin");
  });

  it("keeps Catalog flat and expands Pages from the route", async () => {
    const user = userEvent.setup();
    pathnameState.value = "/admin/pages/page-2";
    window.history.replaceState(null, "", "/admin/pages/page-2");

    render(
      <AdminNavTree
        items={buildAdminNavItems({ pages: manyPages })}
        syncNavHrefs={["/admin/pages/page-2"]}
      />,
    );

    expect(screen.getByRole("link", { name: /Catalog/ })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Expand Catalog|Collapse Catalog/ }),
    ).not.toBeInTheDocument();

    expect(screen.getByRole("button", { name: "Collapse Pages" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(screen.getByRole("link", { name: "Page 2" })).toHaveAttribute("data-active", "true");
    expect(
      screen.getByRole("link", { name: "Page 2" }).querySelector("[data-signal='sync']"),
    ).not.toBeNull();
    expect(screen.getByRole("link", { name: /^Pages/ })).toHaveAttribute("data-within", "true");

    await user.click(screen.getByRole("button", { name: "Expand Shared" }));
    expect(screen.getByRole("link", { name: /^Header$/ })).toBeInTheDocument();
  });

  it("reveals a deep-linked child past the Show more fold", async () => {
    pathnameState.value = "/admin/pages/page-10";
    window.history.replaceState(null, "", "/admin/pages/page-10");

    render(<AdminNavTree items={buildAdminNavItems({ pages: manyPages })} />);

    await waitFor(() => {
      expect(screen.getByRole("link", { name: "Page 10" })).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /Show \d+ more/ })).not.toBeInTheDocument();
  });

  it("opens Shared section from hash deep links", async () => {
    pathnameState.value = "/admin/shared";
    window.history.replaceState(null, "", "/admin/shared#shared-footer");

    render(<AdminNavTree items={buildAdminNavItems({ pages: [] })} />);

    expect(screen.getByRole("button", { name: "Collapse Shared" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await waitFor(() => {
      expect(screen.getByRole("link", { name: /^Footer$/ })).toHaveAttribute(
        "data-active",
        "true",
      );
    });
  });

  it("shows the conflict count on Catalog and pending reviews on Reviews", () => {
    render(
      <AdminNavTree
        items={buildAdminNavItems({
          pages: [],
          syncCounts: { products: 7, collections: 0, pages: 0, settings: 0, total: 7 },
          pendingReviewsCount: 3,
        })}
        syncNavHrefs={["/admin/products"]}
      />,
    );

    const catalog = screen.getByRole("link", { name: /Catalog/ });
    expect(
      within(catalog).getByLabelText("7 Shopify conflicts in Catalog"),
    ).toHaveTextContent("7");
    expect(screen.getByLabelText("3 pending reviews")).toHaveTextContent("3 new");
    expect(screen.queryByLabelText("7 Shopify conflicts to review")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Translations/ }).querySelector("[data-signal]")).toBeNull();
  });

  it("marks a section with a conflict but no count", () => {
    render(<AdminNavTree items={buildAdminNavItems()} syncNavHrefs={["/admin/products"]} />);
    expect(screen.getByRole("link", { name: "Catalog" }).querySelector("[data-signal='sync']")).not.toBeNull();
  });

  it("closes the drawer and marks the section when a hash link leaves for another page", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    const items = buildAdminNavItems();
    const { rerender } = render(<AdminNavTree items={items} onNavigate={onNavigate} />);
    await user.click(screen.getByRole("button", { name: "Expand Shared" }));
    const footer = screen.getByRole("link", { name: "Footer" });
    footer.addEventListener("click", (event) => event.preventDefault());
    await user.click(footer);
    expect(onNavigate).toHaveBeenCalledTimes(1);

    // Next renders the new pathname first and moves the URL afterwards, without a hashchange event.
    pathnameState.value = "/admin/shared";
    rerender(<AdminNavTree items={items} onNavigate={onNavigate} />);
    window.history.replaceState(null, "", "/admin/shared#shared-footer");
    await waitFor(() => {
      expect(screen.getByRole("link", { name: "Footer" })).toHaveAttribute("data-active", "true");
    });
  });

  it("lists the menu in named groups", () => {
    render(<AdminNavTree items={buildAdminNavItems()} />);
    const shop = screen.getByRole("list", { name: "Shop" });
    expect(within(shop).getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Catalog", "Collections", "Reviews", "Marketing",
    ]);
    expect(screen.getByRole("list", { name: "Site" })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "System" })).toBeInTheDocument();
  });
});
