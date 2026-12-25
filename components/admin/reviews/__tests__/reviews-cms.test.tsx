import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const pushToast = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/components/admin/shared/admin-toast", () => ({
  useAdminToast: () => ({ pushToast }),
}));

vi.mock("@/app/admin/actions/reviews", () => ({
  changeProductReviewLocaleAction: vi.fn(async () => ({
    success: "ok",
    translations: [{ locale: "en", title: "Bela", body: "Adoro" }],
  })),
  moderateProductReviewsAction: vi.fn(async () => ({ success: "ok", updated: 1 })),
  deleteProductReviewPhotoAction: vi.fn(async () => ({ success: "ok" })),
  saveProductReviewOriginalAction: vi.fn(async () => ({ success: "ok" })),
  saveProductReviewTranslationAction: vi.fn(async () => ({ success: "ok" })),
  translateProductReviewAction: vi.fn(),
}));

import {
  moderateProductReviewsAction,
  saveProductReviewTranslationAction,
  translateProductReviewAction,
} from "@/app/admin/actions/reviews";
import type { AdminReviewListItem } from "@/lib/reviews/queries";

import { ReviewsCms } from "../reviews-cms";

const localeTabs = [
  { code: "en", label: "English" },
  { code: "pt", label: "Português" },
  { code: "ru", label: "Русский" },
  { code: "es", label: "Español" }, // Draft — editable but not required for publish
];

const pending: AdminReviewListItem = {
  id: "r1",
  productId: "p1",
  productSlug: "lava-ring",
  productName: "Lava Ring",
  productImageUrl: null,
  locale: "en",
  localeConfirmed: false,
  rating: 5,
  title: "Beautiful",
  body: "Love it",
  authorName: "Ana S.",
  authorEmail: "ana@example.com",
  status: "PENDING",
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
};

/** Russian words sent from the Portuguese page, as it happened in production. */
const misfiled: AdminReviewListItem = {
  ...pending,
  id: "r2",
  authorName: "Natalya S.",
  status: "PUBLISHED",
  locale: "pt",
  title: "",
  body: "Браслет очень понравился, ношу не снимая.",
  translations: [{ locale: "en", title: "", body: "I really like the bracelet and wear it daily." }],
};

function renderInbox(items: AdminReviewListItem[]) {
  render(
    <ReviewsCms
      initialPage={{ items, total: items.length, page: 1, pageSize: 100 }}
      initialListState={{
        q: "",
        rating: "ALL",
        page: "1",
      }}
      localeTabs={localeTabs}
      requiredTranslationLocales={["en", "pt", "ru"]}
    />,
  );
  return userEvent.setup();
}

const row = (code: string) =>
  within(document.querySelector<HTMLElement>(`li[data-locale="${code}"]`)!);
const language = () => screen.getByLabelText("Language the buyer wrote in");

describe("ReviewsCms", () => {
  beforeEach(() => vi.clearAllMocks());

  it("renders an empty inbox safely, with search and rating only", () => {
    renderInbox([]);
    expect(screen.getByText(/No reviews found/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Search reviews")).toBeInTheDocument();
    expect(screen.getByLabelText("Rating")).toBeInTheDocument();
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
  });

  it("asks for confirmation before hide", async () => {
    const user = renderInbox([pending]);
    await user.click(screen.getByRole("button", { name: "Hide" }));
    expect(screen.getByRole("heading", { name: /Hide review/i })).toBeInTheDocument();
    expect(moderateProductReviewsAction).not.toHaveBeenCalled();
  });

  it("asks for confirmation before publishing flagged photos", async () => {
    const user = renderInbox([
      { ...pending, signals: [{ signal: "duplicate_sha256", createdAt: pending.createdAt }] },
    ]);
    await user.click(screen.getByRole("button", { name: "Publish" }));
    expect(screen.getByRole("heading", { name: /Publish flagged review/i })).toBeInTheDocument();
    expect(moderateProductReviewsAction).not.toHaveBeenCalled();
  });

  it("groups by what needs attention and opens the first review", () => {
    renderInbox([misfiled, pending, { ...pending, id: "r3", status: "HIDDEN" }]);
    const groups = within(screen.getByRole("navigation", { name: "Reviews" }))
      .getAllByRole("heading")
      .map((heading) => heading.textContent);
    expect(groups).toEqual(["New · 1", "Wrong language on the site · 1", "Hidden · 1"]);
    expect(screen.getByRole("heading", { name: /Ana S\. wrote in/ })).toBeInTheDocument();
  });

  it("fixes a wrongly filed review with one click", async () => {
    vi.mocked(translateProductReviewAction).mockResolvedValue({
      success: "Translated to Portuguese and saved.",
      copy: {
        locale: "ru",
        translations: [
          ...misfiled.translations,
          { locale: "pt", title: "", body: "Gostei muito da pulseira." },
        ],
      },
    });
    const user = renderInbox([misfiled]);
    // The words are Russian whatever the form said, and Portuguese visitors read Russian.
    expect(language()).toHaveValue("ru");
    expect(row("pt").getByText("Visitors see Russian here.")).toBeInTheDocument();
    expect(row("ru").getByText(/own words/)).toBeInTheDocument();

    await user.click(row("pt").getByRole("button", { name: "Translate to Portuguese" }));
    expect(translateProductReviewAction).toHaveBeenCalledWith("r2", "pt");
    expect(await row("pt").findByText("Gostei muito da pulseira.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "On the site · 1" })).toBeInTheDocument();
  });

  it("stops at the first failed translation and says why", async () => {
    vi.mocked(translateProductReviewAction).mockResolvedValue({ error: "AI provider timed out" });
    const user = renderInbox([{ ...pending, translations: [] }]);
    await user.click(screen.getByRole("button", { name: "Translate all 3" }));
    expect(translateProductReviewAction).toHaveBeenCalledTimes(1);
    expect(pushToast).toHaveBeenCalledWith({ message: "AI provider timed out", tone: "error" });
  });

  it("moves the texts when the admin corrects the language", async () => {
    const user = renderInbox([pending]);
    await user.selectOptions(language(), "pt");
    // The submitted text is now the Portuguese original; the old PT text sits under English.
    expect(await row("pt").findByText(/own words/)).toBeInTheDocument();
    expect(language()).toHaveValue("pt");
    expect(row("en").getByText("Bela")).toBeInTheDocument();
  });

  it("edits a translation in place", async () => {
    const user = renderInbox([pending]);
    await user.click(row("pt").getByRole("button", { name: "Edit Portuguese text" }));
    await user.clear(row("pt").getByLabelText("Text"));
    await user.type(row("pt").getByLabelText("Text"), "Gosto imenso");
    await user.click(row("pt").getByRole("button", { name: "Save" }));
    expect(await row("pt").findByText("Gosto imenso")).toBeInTheDocument();
    const sent = vi.mocked(saveProductReviewTranslationAction).mock.calls[0][0];
    expect(Object.fromEntries(sent)).toEqual({
      reviewId: "r1",
      locale: "pt",
      title: "Bela",
      body: "Gosto imenso",
    });
  });

  it("keeps every translation after translate, then edit and save of the buyer's words", async () => {
    vi.mocked(translateProductReviewAction).mockResolvedValue({
      success: "ok",
      copy: {
        locale: "ru",
        translations: [...misfiled.translations, { locale: "pt", title: "", body: "Gostei muito." }],
      },
    });
    const user = renderInbox([misfiled]);
    // The row shows the words themselves, not a reference to them.
    expect(row("ru").getByText(misfiled.body)).toBeInTheDocument();
    await user.click(row("pt").getByRole("button", { name: "Translate to Portuguese" }));
    await row("pt").findByText("Gostei muito.");
    await user.click(row("ru").getByRole("button", { name: /own words/ }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await row("ru").findByRole("button", { name: /own words/ })).toBeInTheDocument();
    expect(row("pt").getByText("Gostei muito.")).toBeInTheDocument();
    expect(row("en").getByText(misfiled.translations[0].body)).toBeInTheDocument();
    expect(screen.queryByText(/Visitors see/)).not.toBeInTheDocument();
  });

  it("can translate an existing translation again", async () => {
    vi.mocked(translateProductReviewAction).mockResolvedValue({ error: "AI provider timed out" });
    const user = renderInbox([pending]);
    await user.click(row("pt").getByRole("button", { name: "Edit Portuguese text" }));
    await user.click(row("pt").getByRole("button", { name: "Translate again" }));
    expect(translateProductReviewAction).toHaveBeenCalledWith("r1", "pt");
    expect(await row("pt").findByText("Adoro")).toBeInTheDocument();
  });

  it("does not block publish when Draft es is empty but Published locales are filled", () => {
    renderInbox([pending]);
    expect(row("es").getByText("Not public yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Publish" })).toBeEnabled();
  });

  it("blocks publish when a required Published locale is missing", () => {
    renderInbox([{ ...pending, translations: [{ locale: "pt", title: "Bela", body: "Adoro" }] }]);
    expect(screen.getByText("To publish, translate to Russian.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Publish" })).toBeDisabled();
  });
});
