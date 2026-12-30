import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  ProductEditorTabs,
  type ProductEditorSection,
} from "@/components/admin/products/product-editor-tabs";

function TabsHarness({ includeShopify = true }: { includeShopify?: boolean }) {
  const [active, setActive] = useState<ProductEditorSection>("essentials");

  return (
    <ProductEditorTabs
      active={active}
      onChange={setActive}
      includeShopify={includeShopify}
    />
  );
}

describe("ProductEditorTabs", () => {
  it("groups the product editor into Shopify and Synarava clusters", () => {
    render(<TabsHarness />);

    expect(screen.getByRole("group", { name: "Shopify" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Synarava" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Title & organization/i })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: /Price Sell/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Inventory/i })).toHaveTextContent("Stock");
    expect(screen.queryByRole("tab", { name: /Catalog/i })).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Metafields/i })).toHaveTextContent("Fields");
    expect(screen.queryByRole("tab", { name: /Content/i })).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Media/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Sync/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Passport/i })).toHaveTextContent("Pass");
    expect(screen.getByRole("tab", { name: /Product page/i })).toHaveTextContent("Page");
    // The Product tab is titled by its own cards, not by a band above them.
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();

    const shopifyGroup = screen.getByRole("group", { name: "Shopify" });
    expect(shopifyGroup).toContainElement(screen.getByRole("tab", { name: /Title & organization/i }));
    expect(shopifyGroup).toContainElement(screen.getByRole("tab", { name: /Price Sell/i }));
    expect(shopifyGroup).toContainElement(screen.getByRole("tab", { name: /Inventory/i }));
    expect(shopifyGroup).toContainElement(screen.getByRole("tab", { name: /Metafields/i }));
    expect(shopifyGroup).toContainElement(screen.getByRole("tab", { name: /Sync/i }));
    const synaravaGroup = screen.getByRole("group", { name: "Synarava" });
    expect(synaravaGroup).toContainElement(screen.getByRole("tab", { name: /Passport/i }));
    expect(synaravaGroup).toContainElement(screen.getByRole("tab", { name: /Product page/i }));
  });

  it("hides Sync and Metafields when includeShopify is false", () => {
    render(<TabsHarness includeShopify={false} />);
    expect(screen.queryByRole("tab", { name: /Sync/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Metafields/i })).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Inventory/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Passport/i })).toBeInTheDocument();
  });

  it("changes the active explanation when a tab is selected", () => {
    render(<TabsHarness />);

    fireEvent.click(screen.getByRole("tab", { name: /Media/i }));

    expect(screen.getByRole("tab", { name: /Media/i })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("heading", { name: "Build the product gallery" })).toBeInTheDocument();
  });

  it("keeps the tabpanel body inside the same root as sticky section chrome", () => {
    render(
      <ProductEditorTabs active="details" onChange={() => {}}>
        <div role="tabpanel" aria-labelledby="product-editor-tab-details">
          Panel body
        </div>
      </ProductEditorTabs>,
    );

    const root = screen.getByRole("tablist").closest("[data-component='ProductEditorTabs']");
    const panel = screen.getByRole("tabpanel");
    expect(root).toContainElement(panel);
  });
});
