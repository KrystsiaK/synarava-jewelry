import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ConflictResolver, type ConflictResolverAdapter } from "@/components/synarava-cms/conflict-resolver";
import type { CatalogConflictField } from "@/lib/shopify/catalog-conflict";

vi.mock("@/components/admin/translations/admin-shopify-check-context", () => ({
  useAdminShopifyCheckRunning: () => false,
}));

vi.mock("@/app/admin/actions/languages", () => ({
  enableLanguageInShopifyAction: vi.fn(),
}));

const titleField: CatalogConflictField = {
  fieldKey: "translation:pt:title",
  label: "Title",
  scope: { kind: "LOCALE", code: "pt", name: "Portuguese", nativeName: "Português" },
  origin: "TRANSLATION",
  targetKind: "NATIVE",
  synaravaValue: "Anel de lava",
  shopifyValue: "Lava ring",
  localFingerprint: "local-title",
  shopifyFingerprint: "shopify-title",
  allowedDirections: ["SHOPIFY_TO_SYNARAVA", "SYNARAVA_TO_SHOPIFY"],
  blockedReason: null,
};

const adapter: ConflictResolverAdapter = {
  entityNoun: "product",
  entityNounPlural: "products",
  ariaLabel: "Product conflicts",
  loadEntityFields: async () => ({ fields: [titleField] }),
  previewSelections: async () => ({ preview: { entries: [], excluded: [] } }),
  applySelections: async () => ({
    outcome: { appliedCount: 0, failedCount: 0, results: [] },
  }),
};

describe("ConflictResolver glass view wiring", () => {
  it("renders the glass view root (adm-glass), not classic section tags", async () => {
    render(
      <ConflictResolver
        open
        onClose={() => undefined}
        adapter={adapter}
        entityIds={["p1"]}
        entities={[{ id: "p1", name: "Lava Ring", detail: "SKU LAVA-1" }]}
        focusedEntityId="p1"
        onToast={() => undefined}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/needs a decision/i)).toBeInTheDocument();
    });

    // AnimatedModal portals to document.body
    expect(document.body.querySelector(".adm-glass")).not.toBeNull();
    expect(screen.queryByText("[ CONFLICTS ]")).not.toBeInTheDocument();
    expect(
      screen.getByText("Pick Shopify or Synarava for each conflict. Nothing is written until you apply."),
    ).toBeInTheDocument();
  });
});
