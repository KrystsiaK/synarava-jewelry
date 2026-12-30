import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ProductListDates, ProductListSignals } from "@/components/admin/products/product-list-signals";
import type { AdminProductListItem } from "@/lib/admin/list-products-shared";

const product: AdminProductListItem = {
  id: "p-1",
  name: "Charm",
  slug: "charm",
  sku: "C-1",
  status: "ACTIVE",
  visibility: "PUBLIC",
  priceCents: 1290,
  shopifyCategoryId: null,
  shopifyCategoryName: null,
  shopifyProductId: null,
  syncStatus: "UNLINKED",
  lastSyncedAt: null,
  publishedAt: null,
  createdAt: "2026-10-13T00:00:00.000Z",
  updatedAt: "2026-10-13T00:00:00.000Z",
  conflictScore: 0,
  imageUrl: null,
  locales: [
    {
      code: "en",
      label: "English",
      percent: 100,
      complete: true,
      reviewed: true,
      syncStatus: null,
      missing: [],
    },
    {
      code: "pt",
      label: "Portuguese",
      percent: 100,
      complete: true,
      reviewed: true,
      syncStatus: "FAILED",
      missing: [],
    },
    {
      code: "ru",
      label: "Russian",
      percent: 100,
      complete: true,
      reviewed: true,
      syncStatus: "CONFLICT",
      missing: [],
    },
    {
      code: "es",
      label: "Spanish",
      percent: 67,
      complete: false,
      reviewed: false,
      syncStatus: "SYNCED",
      missing: ["title"],
    },
    {
      code: "fr",
      label: "French",
      percent: 0,
      complete: false,
      reviewed: false,
      syncStatus: "PENDING",
      missing: ["title"],
    },
  ],
  collections: [],
};

describe("ProductListSignals", () => {
  it("keeps FAILED and CONFLICT visible at 100% and distinct from each other", () => {
    render(<ProductListSignals product={product} />);

    const failed = screen.getByLabelText(/Portuguese translation 100%/i);
    const conflict = screen.getByLabelText(/Russian translation 100%/i);
    expect(failed).toHaveAttribute("data-sync", "FAILED");
    expect(conflict).toHaveAttribute("data-sync", "CONFLICT");
    expect(failed.querySelector("[data-icon='warning']")).not.toBeNull();
    expect(conflict.querySelector("[data-icon='warning']")).not.toBeNull();
    expect(failed.getAttribute("data-tone")).not.toBe(conflict.getAttribute("data-tone"));
  });

  it("keeps six locales on one row and wraps only when there are more than six", () => {
    const six = {
      ...product,
      locales: ["en", "pt", "ru", "es", "fr", "it"].map((code) => ({
        code,
        label: code,
        percent: 100,
        complete: true,
        reviewed: true,
        syncStatus: code === "en" ? null : "SYNCED",
        missing: [],
      })),
    };
    const { rerender } = render(<ProductListSignals product={six} />);
    expect(screen.getByRole("list")).toHaveAttribute("data-wrap", "false");

    rerender(
      <ProductListSignals
        product={{
          ...six,
          locales: [
            ...six.locales,
            {
              code: "de",
              label: "German",
              percent: 40,
              complete: false,
              reviewed: false,
              syncStatus: "PENDING",
              missing: ["title"],
            },
          ],
        }}
      />,
    );
    expect(screen.getByRole("list")).toHaveAttribute("data-wrap", "true");
  });

  it("shows the locale code above the percent and sync icon", () => {
    render(<ProductListSignals product={product} />);

    const chip = screen.getByLabelText(/Portuguese translation 100%/i);
    expect(chip.querySelector(".adm-catalog-locale__code")).toHaveTextContent("PT");
    expect(chip.querySelector(".adm-catalog-locale__meta")).toHaveTextContent("100%");
    expect(chip.querySelector(".adm-catalog-locale__code")?.nextElementSibling).toHaveClass(
      "adm-catalog-locale__meta",
    );
  });

  it("shows CheckCircle for SYNCED and Clock for PENDING, and no icon for English", () => {
    render(<ProductListSignals product={product} />);

    expect(screen.getByLabelText(/Spanish translation 67%/i).querySelector("[data-icon='check']")).not.toBeNull();
    expect(screen.getByLabelText(/French translation 0%/i).querySelector("[data-icon='clock']")).not.toBeNull();
    expect(screen.getByLabelText(/English translation 100%/i).querySelector("[data-icon]")).toBeNull();
  });

  it("keeps updated and published dates on one line", () => {
    render(<ProductListDates product={product} live={false} />);
    expect(screen.getByText(/Updated .+ · Not published/)).toHaveClass("adm-catalog-card__dates");
  });

  it("never says Not published about a public record without a publish date", () => {
    render(<ProductListDates product={product} live />);
    expect(screen.queryByText(/Not published/)).not.toBeInTheDocument();
  });
});
