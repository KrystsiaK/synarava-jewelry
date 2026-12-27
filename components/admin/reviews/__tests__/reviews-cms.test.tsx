import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";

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
import { reviewsDraftStore } from "../use-reviews-drafts";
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

function inbox(items: AdminReviewListItem[]) {
  return (
    <ReviewsCms
      initialPage={{ items, total: items.length, page: 1, pageSize: 100 }}
      initialListState={{
        q: "",
        rating: "ALL",
        page: "1",
      }}
      localeTabs={localeTabs}
      requiredTranslationLocales={["en", "pt", "ru"]}
    />
  );
}

function renderInbox(items: AdminReviewListItem[]) {
  render(inbox(items));
  return userEvent.setup();
}

const tab = (name: string) => screen.getByRole("tab", { name: new RegExp(`^${name}`) });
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

  it("translates only the open language and says why a translation failed", async () => {
    vi.mocked(translateProductReviewAction).mockResolvedValue({ error: "AI provider timed out" });
    const user = renderInbox([{ ...pending, translations: [] }]);
    expect(screen.queryByRole("button", { name: /Translate all/ })).not.toBeInTheDocument();
    await user.click(tab("Português"));
    await user.click(panel().getByRole("button", { name: "Translate to Portuguese" }));
    expect(translateProductReviewAction).toHaveBeenCalledTimes(1);
    expect(translateProductReviewAction).toHaveBeenCalledWith("r1", "pt");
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
      "Original", "English", "Português", "Русский", "Español, Not translated yet",
    ]);
    expect(tab("Original")).toHaveAttribute("aria-selected", "true");
    expect(document.querySelectorAll('[data-empty="true"]')).toHaveLength(1);
    expect(tab("Español")).toHaveAttribute("data-empty", "true");
    expect(screen.queryByRole("button", { name: /Translate all/ })).not.toBeInTheDocument();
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

  it("saves the untouched title too when the review is no longer in the list", async () => {
    const user = renderInbox([pending, misfiled]);
    await user.type(panel().getByLabelText("Text"), "!");
    cleanup();
    renderInbox([misfiled]);
    await user.click(screen.getByRole("button", { name: "Save all" }));
    await waitFor(() => expect(reviewsDraftStore.hasDrafts()).toBe(false));
    expect(saveProductReviewCopyAction).toHaveBeenCalledWith({
      reviewId: "r1",
      copies: [
        { locale: "original", title: "Beautiful", body: "Love it!", baseTitle: "Beautiful", baseBody: "Love it" },
      ],
    });
  });

  it("keeps the screen and the text when the connection drops, and still saves the rest", async () => {
    const user = renderInbox([pending, misfiled]);
    await user.type(panel().getByLabelText("Text"), "!");
    await user.click(screen.getByRole("button", { name: /Natalya/ }));
    await user.type(panel().getByLabelText("Text"), "!");
    vi.mocked(saveProductReviewCopyAction).mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await user.click(screen.getByRole("button", { name: "Save all" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not reach the server");
    expect(reviewsDraftStore.reviewIds()).toEqual(["r1"]);
  });

  it("drops the Save all error once the drafts change", async () => {
    const user = renderInbox([pending, misfiled]);
    await user.type(panel().getByLabelText("Text"), "!");
    await user.click(screen.getByRole("button", { name: /Natalya/ }));
    vi.mocked(saveProductReviewCopyAction).mockResolvedValueOnce({ error: "Changed elsewhere." });
    await user.click(screen.getByRole("button", { name: "Save all" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Changed elsewhere.");
    await user.type(panel().getByLabelText("Text"), "!");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows the draft after a reload without a hydration mismatch", async () => {
    const browser = globalThis.window;
    vi.stubGlobal("window", undefined);
    const html = renderToString(inbox([pending]));
    vi.stubGlobal("window", browser);
    sessionStorage.setItem(
      "adm-draft:reviews",
      JSON.stringify({ "r1\u001foriginal": { base: "Beautiful\u001fLove it", value: "Beautiful\u001fTyped" } }),
    );
    const host = document.body.appendChild(document.createElement("div"));
    host.innerHTML = html;
    const onRecoverableError = vi.fn();
    const root = await act(async () => hydrateRoot(host, inbox([pending]), { onRecoverableError }));
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(panel().getByLabelText("Text")).toHaveValue("Typed");
    act(() => root.unmount());
    host.remove();
  });

  it("marks unsaved languages and disables publish and written-in until save", async () => {
    const user = renderInbox([pending]);
    await user.type(panel().getByLabelText("Text"), "!");
    expect(tab("Original")).toHaveAttribute("data-dirty", "true");
    expect(screen.getByText("Unsaved: Original")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Publish" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Hide" })).not.toBeInTheDocument();
    expect(language()).toBeDisabled();
    expect(language()).toHaveAttribute("title", "Save or discard your changes first");
    expect(screen.getByRole("button", { name: "Discard" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Save$/ })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Original, Unsaved changes" })).toBeInTheDocument();
    expect(screen.getByText("Unsaved")).toBeInTheDocument();
  });

  it("names every changed language in the footer", async () => {
    const user = renderInbox([pending]);
    await user.click(tab("Português"));
    await user.type(panel().getByLabelText("Text"), "!");
    await user.click(tab("Русский"));
    await user.type(panel().getByLabelText("Text"), "!");
    expect(screen.getByText("Unsaved: PT, RU")).toBeInTheDocument();
  });

  it("counts unsaved reviews on the list bar, including reviews off this page", async () => {
    reviewsDraftStore.set("r-other", "pt", "body", "Rascunho", { title: "", body: "" });
    const user = renderInbox([pending]);
    await user.type(panel().getByLabelText("Text"), "!");
    expect(screen.getByText("2 unsaved")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Discard all" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save all" })).toBeInTheDocument();
  });

  it("saves every unsaved review, including reviews off this page", async () => {
    reviewsDraftStore.set("r-other", "pt", "body", "Rascunho", { title: "", body: "" });
    const user = renderInbox([pending]);
    await user.type(panel().getByLabelText("Text"), "!");
    await user.click(screen.getByRole("button", { name: "Save all" }));
    await waitFor(() => {
      expect(saveProductReviewCopyAction).toHaveBeenCalledWith(
        expect.objectContaining({ reviewId: "r-other" }),
      );
      expect(saveProductReviewCopyAction).toHaveBeenCalledWith(
        expect.objectContaining({ reviewId: "r1" }),
      );
    });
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
    expect(screen.getByRole("button", { name: "Keep editing" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Replace" })).toBeInTheDocument();
    expect(translateProductReviewAction).not.toHaveBeenCalled();
  });

  it("asks before discarding one review", async () => {
    const user = renderInbox([pending]);
    await user.type(panel().getByLabelText("Text"), "!");
    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.getByRole("heading", { name: "Discard changes?" })).toBeInTheDocument();
    expect(screen.getByText("This review goes back to its last saved text.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Keep editing" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(panel().getByLabelText("Text")).toHaveValue("Love it!");
  });

  it("asks before discarding every review", async () => {
    reviewsDraftStore.set("r-other", "pt", "body", "Rascunho", { title: "", body: "" });
    const user = renderInbox([pending]);
    await user.type(panel().getByLabelText("Text"), "!");
    await user.click(screen.getByRole("button", { name: "Discard all" }));
    expect(screen.getByRole("heading", { name: "Discard all changes?" })).toBeInTheDocument();
    expect(screen.getByText("2 reviews go back to their last saved text.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Keep editing" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Discard all" }).length).toBeGreaterThan(1);
  });

  it("shimmers translated text once, and skips the shimmer when motion is reduced", async () => {
    vi.mocked(translateProductReviewAction).mockResolvedValue({
      title: "",
      body: "Gostei muito da pulseira.",
    });
    const user = renderInbox([misfiled]);
    await user.click(tab("Português"));
    await user.click(panel().getByRole("button", { name: "Translate to Portuguese" }));
    expect(await panel().findByDisplayValue("Gostei muito da pulseira.")).toBeInTheDocument();
    expect(document.querySelector(".adm-glass__copy--shimmer")).toBeTruthy();

    cleanup();
    reviewsDraftStore.resetForTests();
    vi.mocked(window.matchMedia).mockImplementation((query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    const reduced = renderInbox([misfiled]);
    await reduced.click(tab("Português"));
    await reduced.click(panel().getByRole("button", { name: "Translate to Portuguese" }));
    expect(await panel().findByDisplayValue("Gostei muito da pulseira.")).toBeInTheDocument();
    expect(document.querySelector(".adm-glass__copy--shimmer")).toBeNull();
    vi.mocked(window.matchMedia).mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  });

  it("names the language when a changed translation has empty text", async () => {
    const user = renderInbox([pending]);
    await user.click(tab("Português"));
    await user.clear(panel().getByLabelText("Text"));
    expect(screen.getByText("Add text in Portuguese before saving.")).toBeInTheDocument();
  });

  it("keeps typed text after a conflict and saves again with the new base", async () => {
    vi.mocked(saveProductReviewCopyAction)
      .mockResolvedValueOnce({
        error: "This text was changed elsewhere. Check it and save again.",
        copy: {
          locale: "en",
          localeConfirmed: false,
          title: "Beautiful",
          body: "Love it",
          translations: [
            { locale: "pt", title: "Bela", body: "Adoro agora" },
            { locale: "ru", title: "Красиво", body: "Люблю" },
          ],
        },
      })
      .mockResolvedValueOnce({
        success: "Saved.",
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
    const user = renderInbox([pending]);
    await user.click(tab("Português"));
    await user.clear(panel().getByLabelText("Text"));
    await user.type(panel().getByLabelText("Text"), "Gosto imenso");
    await user.click(screen.getByRole("button", { name: /^Save$/ }));
    expect(await screen.findByDisplayValue("Gosto imenso")).toBeInTheDocument();
    expect(pushToast).toHaveBeenCalledWith({
      message: "This text was changed elsewhere. Check it and save again.",
      tone: "error",
    });

    await user.click(screen.getByRole("button", { name: /^Save$/ }));
    expect(saveProductReviewCopyAction).toHaveBeenLastCalledWith({
      reviewId: "r1",
      copies: [
        {
          locale: "pt",
          title: "Bela",
          body: "Gosto imenso",
          baseTitle: "Bela",
          baseBody: "Adoro agora",
        },
      ],
    });
  });

  it("saves the rest when one review fails or is empty", async () => {
    const second: AdminReviewListItem = {
      ...pending,
      id: "r3",
      authorName: "Bea L.",
    };
    vi.mocked(saveProductReviewCopyAction).mockImplementation(async ({ reviewId }) => {
      if (reviewId === "r1") {
        return { error: "Could not save the review." };
      }
      return {
        success: "Saved.",
        copy: {
          locale: "en",
          localeConfirmed: false,
          title: "Beautiful",
          body: "Love it!",
          translations: second.translations,
        },
      };
    });
    const user = renderInbox([pending, second]);
    await user.type(panel().getByLabelText("Text"), "!");
    await user.click(screen.getByRole("button", { name: /Bea L\./ }));
    await user.type(panel().getByLabelText("Text"), "!");
    await user.click(screen.getByRole("button", { name: "Save all" }));
    await waitFor(() => {
      expect(saveProductReviewCopyAction).toHaveBeenCalledWith(
        expect.objectContaining({ reviewId: "r1" }),
      );
      expect(saveProductReviewCopyAction).toHaveBeenCalledWith(
        expect.objectContaining({ reviewId: "r3" }),
      );
    });
    expect(pushToast).not.toHaveBeenCalledWith({ message: "Saved.", tone: "success" });
    expect(pushToast).toHaveBeenCalledWith({
      message: "Could not save the review.",
      tone: "error",
    });
    expect(reviewsDraftStore.dirtyLocales("r1").length).toBeGreaterThan(0);
    expect(reviewsDraftStore.dirtyLocales("r3")).toEqual([]);
  });

  it("saves the rest when one review has empty text", async () => {
    const second: AdminReviewListItem = {
      ...pending,
      id: "r3",
      authorName: "Bea L.",
    };
    const user = renderInbox([pending, second]);
    await user.click(tab("Português"));
    await user.clear(panel().getByLabelText("Text"));
    await user.click(screen.getByRole("button", { name: /Bea L\./ }));
    await user.type(panel().getByLabelText("Text"), "!");
    await user.click(screen.getByRole("button", { name: "Save all" }));
    await waitFor(() => {
      expect(saveProductReviewCopyAction).toHaveBeenCalledWith(
        expect.objectContaining({ reviewId: "r3" }),
      );
    });
    expect(saveProductReviewCopyAction).not.toHaveBeenCalledWith(
      expect.objectContaining({ reviewId: "r1" }),
    );
    expect(pushToast).not.toHaveBeenCalledWith({ message: "Saved.", tone: "success" });
    expect(reviewsDraftStore.dirtyLocales("r1").length).toBeGreaterThan(0);
    expect(reviewsDraftStore.dirtyLocales("r3")).toEqual([]);
  });
});
