import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi, beforeEach } from "vitest";

import {
  ProductPairingSelectionProvider,
  useOptionalProductPairingSelection,
} from "@/components/commerce/product-pairing-selection";
import type { ProductPairingPartner } from "@/lib/commerce/product-pairing-partners";
import type { ProductSummary } from "@/lib/content/catalog";

const replaceState = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/en/products/base",
  useSearchParams: () => new URLSearchParams(""),
}));

function TestConsumer() {
  const ctx = useOptionalProductPairingSelection();
  return (
    <button type="button" onClick={() => ctx?.selectPartner("addon")}>
      Select addon
    </button>
  );
}

const base = {
  slug: "base",
  sourceSlug: "base-src",
  title: "Base",
} as ProductSummary;

const partners = [
  {
    available: true,
    product: {
      slug: "addon",
      sourceSlug: "addon-src",
      title: "Addon",
    } as ProductSummary,
  },
] as ProductPairingPartner[];

describe("ProductPairingSelectionProvider", () => {
  beforeEach(() => {
    replaceState.mockClear();
    vi.stubGlobal("history", {
      ...window.history,
      replaceState: replaceState,
      state: null,
    });
    window.history.replaceState(null, "", "/en/products/base");
  });

  it("sets ?with= via history.replaceState (URL remains single source of truth)", async () => {
    const user = userEvent.setup();
    render(
      <ProductPairingSelectionProvider product={base} partners={partners}>
        <TestConsumer />
      </ProductPairingSelectionProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Select addon" }));

    expect(replaceState).toHaveBeenCalledWith(null, "", "/en/products/base?with=addon");
  });
});