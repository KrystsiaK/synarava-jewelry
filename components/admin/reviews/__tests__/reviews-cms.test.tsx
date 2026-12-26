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
  saveProductReviewCopyAction: vi.fn(async () => ({
    success: "ok",
    copy: {
      locale: "en",
      title: "Beautiful",
      body: "Love it",
      translations: [
        { locale: "pt", title: "Bela", body: "Gosto imenso" },
        { locale: "ru", title: "Красиво", body: "Люблю" },
      ],
    },
  })),
  translateProductReviewAction: vi.fn(),
}));

import {
  moderateProductReviewsAction,
  saveProductReviewCopyAction,
  translateProductReviewAction,
} from "@/app/admin/actions/reviews";
import { reviewsDraftStore } from "@/lib/admin/draft-store";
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

const tab = (name: string) => screen.getByRole("tab", { name });
const panel = () => within(screen.getByRole("tabpanel"));
const language = () => screen.getByLabelText("Language the buyer wrote in");

describe("ReviewsCms", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(saveProductReviewCopyAction).mockResolvedValue({
      success: "ok",
      copy: {
        locale: "en",
        localeConfirmed: false,
        title: "Beautiful",
        body: "Love it",
        translations: [
          { locale: "pt", title: "Bela", body: "Gosto imenso" },
          { locale: "ru", title: "Красиво", body: "Люблю" },
        ],
      },
    });
    reviewsDraftStore.resetForTests();
    sessionStorage.clear();
  });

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
    expect(groups).toEqual(["New · 1", "Needs translation · 1", "Hidden · 1"]);
    expect(screen.getByRole("heading", { name: "Ana S." })).toBeInTheDocument();
  });

  it("fixes a wrongly filed review with one click", async () => {
    vi.mocked(translateProductReviewAction).mockResolvedValue({
      title: "",
      body: "Gostei muito da pulseira.",
    });
    vi.mocked(saveProductReviewCopyAction).mockResolvedValue({
      success: "ok",
      copy: {
        locale: "ru",
        title: "",
        body: misfiled.body,
        translations: [
          ...misfiled.translations,
          { locale: "pt", title: "", body: "Gostei muito da pulseira." },
        ],
      },
    });
    const user = renderInbox([misfiled]);
    expect(language()).toHaveValue("ru");
    await user.click(tab("Русский"));
    expect(panel().getByText(/Same as the original/)).toBeInTheDocument();
    await user.click(tab("Português"));
    expect(panel().getByLabelText("Text")).toHaveValue("");

    await user.click(panel().getByRole("button", { name: "Translate to Portuguese" }));
    expect(translateProductReviewAction).toHaveBeenCalledWith("r2", "pt");
    expect(await panel().findByDisplayValue("Gostei muito da pulseira.")).toBeInTheDocument();
    expect(pushToast).toHaveBeenCalledWith({
      message: "Draft ready. Check it and press Save.",
      tone: "success",
    });

    await user.click(screen.getByRole("button", { name: /^Save$/ }));
    expect(saveProductReviewCopyAction).toHaveBeenCalled();
    expect(await screen.findByRole("heading", { name: "On the site · 1" })).toBeInTheDocument();
  });

  it("says that it is translating while the AI works", async () => {
    let finish!: (result: { error: string }) => void;
    vi.mocked(translateProductReviewAction).mockReturnValue(
      new Promise((resolve) => { finish = resolve; }),
    );
    const user = renderInbox([misfiled]);
    await user.click(tab("Português"));
    await user.click(panel().getByRole("button", { name: "Translate to Portuguese" }));
    expect(panel().getByRole("status")).toHaveTextContent("Translating to Portuguese…");
    finish({ error: "AI provider timed out" });
    expect(await panel().findByLabelText("Text")).toHaveValue("");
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
    expect(language()).toHaveValue("pt");
    await user.click(tab("Português"));
    expect(panel().getByText(/Same as the original/)).toBeInTheDocument();
    await user.click(tab("English"));
    expect(panel().getByDisplayValue("Bela")).toBeInTheDocument();
  });

  it("edits a translation in place", async () => {
    const user = renderInbox([pending]);
    await user.click(tab("Português"));
    expect(panel().queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(panel().queryByRole("button", { name: "Write it yourself" })).not.toBeInTheDocument();
    await user.clear(panel().getByLabelText("Text"));
    await user.type(panel().getByLabelText("Text"), "Gosto imenso");
    await user.click(screen.getByRole("button", { name: /^Save$/ }));
    expect(saveProductReviewCopyAction).toHaveBeenCalledWith({
      reviewId: "r1",
      copies: [
        {
          locale: "pt",
          title: "Bela",
          body: "Gosto imenso",
          baseTitle: "Bela",
          baseBody: "Adoro",
        },
      ],
    });
    expect(await panel().findByDisplayValue("Gosto imenso")).toBeInTheDocument();
  });

  it("keeps every translation after translate, then edit and save of the buyer's words", async () => {
    vi.mocked(translateProductReviewAction).mockResolvedValue({
      title: "",
      body: "Gostei muito.",
    });
    vi.mocked(saveProductReviewCopyAction)
      .mockResolvedValueOnce({
        success: "ok",
        copy: {
          locale: "ru",
          title: "",
          body: misfiled.body,
          translations: [...misfiled.translations, { locale: "pt", title: "", body: "Gostei muito." }],
        },
      })
      .mockResolvedValueOnce({
        success: "ok",
        copy: {
          locale: "ru",
          title: "",
          body: `${misfiled.body}.`,
          translations: [...misfiled.translations, { locale: "pt", title: "", body: "Gostei muito." }],
        },
      });
    const user = renderInbox([misfiled]);
    await user.click(tab("Português"));
    await user.click(panel().getByRole("button", { name: "Translate to Portuguese" }));
    await panel().findByDisplayValue("Gostei muito.");
    await user.click(screen.getByRole("button", { name: /^Save$/ }));
    await user.click(tab("Original"));
    await user.type(panel().getByLabelText("Text"), ".");
    await user.click(screen.getByRole("button", { name: /^Save$/ }));
    expect(await panel().findByDisplayValue(`${misfiled.body}.`)).toBeInTheDocument();
    await user.click(tab("Português"));
    expect(panel().getByDisplayValue("Gostei muito.")).toBeInTheDocument();
    await user.click(tab("English"));
    expect(panel().getByDisplayValue(misfiled.translations[0].body)).toBeInTheDocument();
  });

  it("can translate an existing translation again", async () => {
    vi.mocked(translateProductReviewAction).mockResolvedValue({ error: "AI provider timed out" });
    const user = renderInbox([pending]);
    await user.click(tab("Português"));
    await user.click(panel().getByRole("button", { name: "Translate again" }));
    expect(translateProductReviewAction).toHaveBeenCalledWith("r1", "pt");
    expect(await panel().findByDisplayValue("Adoro")).toBeInTheDocument();
  });

  it("has the original and every site language as tabs, and marks the untranslated ones", () => {
    renderInbox([pending]);
    expect(screen.getAllByRole("tab").map((item) => item.getAttribute("aria-label"))).toEqual([
      "Original", "English", "Português", "Русский", "Español",
    ]);
    expect(tab("Original")).toHaveAttribute("aria-selected", "true");
    expect(document.querySelectorAll('[data-conflict="true"]')).toHaveLength(1);
    expect(tab("Español")).toHaveAttribute("data-conflict", "true");
  });

  it("does not block publish when Draft es is empty but Published locales are filled", async () => {
    const user = renderInbox([pending]);
    await user.click(tab("Español"));
    expect(panel().getByText(/not public yet/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Publish" })).toBeEnabled();
  });

  it("blocks publish when a required Published locale is missing", () => {
    renderInbox([{ ...pending, translations: [{ locale: "pt", title: "Bela", body: "Adoro" }] }]);
    expect(screen.getByText("To publish, translate to Russian.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Publish" })).toBeDisabled();
  });

  it("marks unsaved languages and disables publish and written-in until save", async () => {
    const user = renderInbox([pending]);
    await user.type(panel().getByLabelText("Text"), "!");
    expect(tab("Original")).toHaveAttribute("data-dirty", "true");
    expect(screen.getByRole("button", { name: "Publish" })).toBeDisabled();
    expect(language()).toBeDisabled();
    expect(screen.getByRole("button", { name: "Hide" })).toBeEnabled();
  });

  it("disables translate while the original has unsaved edits", async () => {
    const user = renderInbox([pending]);
    await user.type(panel().getByLabelText("Text"), "!");
    await user.click(tab("Português"));
    expect(panel().getByRole("button", { name: "Translate again" })).toBeDisabled();
    expect(panel().getByText("Save the original first")).toBeInTheDocument();
  });

  it("asks before replacing unsaved translation text", async () => {
    const user = renderInbox([pending]);
    await user.click(tab("Português"));
    await user.type(panel().getByLabelText("Text"), " extra");
    await user.click(panel().getByRole("button", { name: "Translate again" }));
    expect(screen.getByRole("heading", { name: "Replace your unsaved text?" })).toBeInTheDocument();
    expect(translateProductReviewAction).not.toHaveBeenCalled();
  });

  it("names the language when a changed translation has empty text", async () => {
    const user = renderInbox([pending]);
    await user.click(tab("Português"));
    await user.clear(panel().getByLabelText("Text"));
    expect(screen.getByRole("button", { name: /^Save$/ })).toBeDisabled();
    expect(screen.getByText("Add text in Portuguese before saving.")).toBeInTheDocument();
  });
});
