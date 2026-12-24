import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/components/admin/shared/admin-toast", () => ({
  useAdminToast: () => ({ pushToast: vi.fn() }),
}));

vi.mock("@/app/admin/actions/reviews", () => ({
  changeProductReviewLocaleAction: vi.fn(async () => ({
    success: "ok",
    translations: [{ locale: "en", title: "Bela", body: "Adoro" }],
  })),
  moderateProductReviewsAction: vi.fn(async () => ({ success: "ok", updated: 1 })),
  deleteProductReviewPhotoAction: vi.fn(async () => ({ success: "ok" })),
  deleteProductReviewAction: vi.fn(async () => ({ success: "ok" })),
  saveProductReviewOriginalAction: vi.fn(async () => ({ success: "ok" })),
  saveProductReviewTranslationAction: vi.fn(async () => ({ success: "ok" })),
  generateProductReviewTranslationAction: vi.fn(async () => ({
    success: "ok",
    title: "T",
    body: "B",
  })),
}));

import { ReviewsCms } from "../reviews-cms";

const localeTabs = [
  { code: "en", label: "English" },
  { code: "pt", label: "Português" },
  { code: "ru", label: "Русский" },
  { code: "es", label: "Español" }, // Draft — editable but not required for publish
];

const requiredTranslationLocales = ["en", "pt", "ru"];

const emptyPage = {
  items: [],
  total: 0,
  page: 1,
  pageSize: 25,
};

const samplePage = {
  items: [
    {
      id: "r1",
      productId: "p1",
      productSlug: "lava-ring",
      productName: "Lava Ring",
      locale: "en",
      rating: 5,
      title: "Beautiful",
      body: "Love it",
      authorName: "Ana S.",
      authorEmail: "ana@example.com",
      status: "PENDING" as const,
      verifiedPurchase: false,
      createdAt: "2026-11-15T00:00:00.000Z",
      moderatedAt: null,
      moderatedBy: null,
      translations: [
        { locale: "pt", title: "Bela", body: "Adoro" },
        { locale: "ru", title: "Красиво", body: "Люблю" },
      ],
      photos: [],
      signals: [],
    },
  ],
  total: 1,
  page: 1,
  pageSize: 25,
};

const initialListState = {
  q: "",
  status: "ALL" as const,
  product: "ALL",
  rating: "ALL" as const,
  locale: "ALL" as const,
  from: "",
  to: "",
  sort: "newest" as const,
  page: "1",
};

describe("ReviewsCms", () => {
  it("renders an empty table safely", () => {
    render(
      <ReviewsCms
        initialPage={emptyPage}
        initialListState={initialListState}
        products={[]}
        localeTabs={localeTabs}
        requiredTranslationLocales={requiredTranslationLocales}
      />,
    );
    expect(screen.getByText(/No reviews match these filters/i)).toBeInTheDocument();
  });

  it("asks for confirmation before hide", async () => {
    const user = userEvent.setup();
    render(
      <ReviewsCms
        initialPage={samplePage}
        initialListState={initialListState}
        products={[{ id: "p1", slug: "lava-ring", name: "Lava Ring" }]}
        localeTabs={localeTabs}
        requiredTranslationLocales={requiredTranslationLocales}
      />,
    );
    // Prefer the row icon action (aria-label), not the disabled bulk button.
    await user.click(screen.getAllByRole("button", { name: "Hide" }).at(-1)!);
    expect(screen.getByRole("heading", { name: /Hide review/i })).toBeInTheDocument();
  });

  it("moves the texts when the original language is corrected", async () => {
    const user = userEvent.setup();
    render(
      <ReviewsCms
        initialPage={samplePage}
        initialListState={initialListState}
        products={[]}
        localeTabs={localeTabs}
        requiredTranslationLocales={requiredTranslationLocales}
      />,
    );
    await user.selectOptions(screen.getByLabelText("Original is written in"), "pt");
    // The submitted text is now the Portuguese original; the old PT text sits under English.
    expect(await screen.findByText("Title (original)")).toBeInTheDocument();
    expect(screen.getByLabelText("Original is written in")).toHaveValue("pt");
    await user.click(screen.getByRole("tab", { name: /English/ }));
    expect(screen.getByLabelText("Title (EN)")).toHaveValue("Bela");
  });

  it("exposes status filter options", () => {
    render(
      <ReviewsCms
        initialPage={samplePage}
        initialListState={initialListState}
        products={[]}
        localeTabs={localeTabs}
        requiredTranslationLocales={requiredTranslationLocales}
      />,
    );
    expect(screen.getByLabelText("Status")).toBeInTheDocument();
    expect(screen.getByLabelText("Search")).toBeInTheDocument();
  });

  it("does not block publish when Draft es is empty but Published locales are filled", () => {
    render(
      <ReviewsCms
        initialPage={samplePage}
        initialListState={initialListState}
        products={[]}
        localeTabs={localeTabs}
        requiredTranslationLocales={requiredTranslationLocales}
      />,
    );
    expect(screen.queryByText(/Fill translations/i)).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Publish$/i }).length).toBeGreaterThan(0);
  });

  it("blocks publish when a required Published locale is missing", () => {
    render(
      <ReviewsCms
        initialPage={{
          ...samplePage,
          items: [
            {
              ...samplePage.items[0],
              translations: [{ locale: "pt", title: "Bela", body: "Adoro" }],
            },
          ],
        }}
        initialListState={initialListState}
        products={[]}
        localeTabs={localeTabs}
        requiredTranslationLocales={requiredTranslationLocales}
      />,
    );
    expect(screen.getByText(/Fill translations: RU/i)).toBeInTheDocument();
  });
});
