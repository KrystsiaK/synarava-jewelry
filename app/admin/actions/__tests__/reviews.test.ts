import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  changeProductReviewLocale: vi.fn(),
  changeProductReviewLocaleInTx: vi.fn(),
  requireAdminSession: vi.fn(),
  setProductReviewStatus: vi.fn(),
  setProductReviewsSettings: vi.fn(),
  findMany: vi.fn(),
  findUnique: vi.fn(),
  generateReviewTranslation: vi.fn(),
  upsertProductReviewTranslation: vi.fn(),
  reviewUploadEventFindMany: vi.fn(),
  revalidatePath: vi.fn(),
  revalidateStorefrontPath: vi.fn(),
  transaction: vi.fn(),
  reviewUpdate: vi.fn(),
  translationUpsert: vi.fn(),
}));

vi.mock("@/lib/auth/admin-session", () => ({
  requireAdminSession: mocks.requireAdminSession,
}));
vi.mock("@/lib/reviews/site-locales", () => ({
  getReviewSiteLocales: async () => ["en", "pt", "ru"],
}));
vi.mock("@/lib/reviews/mutations", () => ({
  changeProductReviewLocale: mocks.changeProductReviewLocale,
  changeProductReviewLocaleInTx: mocks.changeProductReviewLocaleInTx,
  setProductReviewStatus: mocks.setProductReviewStatus,
  ReviewPublishTranslationsError: class ReviewPublishTranslationsError extends Error {
    missingLocales: string[];
    constructor(missingLocales: string[]) {
      super(`Fill translations: ${missingLocales.map((c) => c.toUpperCase()).join(", ")}`);
      this.missingLocales = missingLocales;
    }
  },
  updateProductReviewOriginal: vi.fn(),
  upsertProductReviewTranslation: mocks.upsertProductReviewTranslation,
}));
vi.mock("@/lib/reviews/ai-generate", () => ({
  generateReviewTranslation: mocks.generateReviewTranslation,
}));
vi.mock("@/lib/reviews/settings", () => ({
  setProductReviewsSettings: mocks.setProductReviewsSettings,
}));
vi.mock("@/lib/db", () => ({
  db: {
    productReview: { findMany: mocks.findMany, findUnique: mocks.findUnique, update: mocks.reviewUpdate },
    productReviewTranslation: { upsert: mocks.translationUpsert },
    reviewUploadEvent: { findMany: mocks.reviewUploadEventFindMany },
    $transaction: mocks.transaction,
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/content/revalidate-storefront", () => ({
  revalidateStorefrontPath: mocks.revalidateStorefrontPath,
}));

import {
  changeProductReviewLocaleAction,
  moderateProductReviewsAction,
  saveProductReviewCopyAction,
  saveProductReviewsSettingsAction,
  translateProductReviewAction,
} from "../reviews";

describe("admin review actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAdminSession.mockResolvedValue({ username: "admin" });
    mocks.setProductReviewStatus.mockResolvedValue(1);
    mocks.findMany.mockResolvedValue([{ product: { slug: "lava-ring" } }]);
    mocks.reviewUploadEventFindMany.mockResolvedValue([]);
    mocks.setProductReviewsSettings.mockResolvedValue({ moderationBeforePublish: true });
  });

  it("refuses moderation without a session", async () => {
    mocks.requireAdminSession.mockRejectedValue(new Error("NEXT_REDIRECT"));
    const formData = new FormData();
    formData.set("status", "PUBLISHED");
    formData.append("ids", "r1");
    await expect(moderateProductReviewsAction(formData)).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.setProductReviewStatus).not.toHaveBeenCalled();
  });

  it("changes the original language only with a session and a known language", async () => {
    mocks.changeProductReviewLocale.mockResolvedValue([]);
    await expect(changeProductReviewLocaleAction("r1", "xx")).resolves.toHaveProperty("error");
    expect(mocks.changeProductReviewLocale).not.toHaveBeenCalled();

    // Polish is not a site locale, buyers still write in it.
    await expect(changeProductReviewLocaleAction("r1", "pl")).resolves.toMatchObject({
      success: expect.stringContaining("Polish"),
      translations: [],
    });

    mocks.changeProductReviewLocale.mockClear();
    mocks.requireAdminSession.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(changeProductReviewLocaleAction("r1", "pt")).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.changeProductReviewLocale).not.toHaveBeenCalled();
  });

  describe("translateProductReviewAction", () => {
    const russian = "Браслет очень понравился, ношу не снимая.";
    const row = { locale: "pt", localeConfirmed: false, body: russian, translations: [] };

    it("returns generated copy and writes nothing", async () => {
      mocks.findUnique.mockResolvedValue(row);
      mocks.generateReviewTranslation.mockResolvedValue({ ok: true, title: "", body: "Gostei." });

      await expect(translateProductReviewAction("r1", "pt")).resolves.toEqual({
        title: "",
        body: "Gostei.",
      });
      expect(mocks.changeProductReviewLocale).not.toHaveBeenCalled();
      expect(mocks.upsertProductReviewTranslation).not.toHaveBeenCalled();
      expect(mocks.revalidateStorefrontPath).not.toHaveBeenCalled();
      expect(mocks.revalidatePath).not.toHaveBeenCalled();
    });

    it("returns the generator error and writes nothing", async () => {
      mocks.findUnique.mockResolvedValue({ ...row, localeConfirmed: true });
      mocks.generateReviewTranslation.mockResolvedValue({ ok: false, message: "AI timed out" });
      await expect(translateProductReviewAction("r1", "en")).resolves.toEqual({
        error: "AI timed out",
      });
      expect(mocks.changeProductReviewLocale).not.toHaveBeenCalled();
      expect(mocks.upsertProductReviewTranslation).not.toHaveBeenCalled();
    });

    it("refuses without a session", async () => {
      mocks.requireAdminSession.mockRejectedValue(new Error("NEXT_REDIRECT"));
      await expect(translateProductReviewAction("r1", "en")).resolves.toHaveProperty("error");
      expect(mocks.findUnique).not.toHaveBeenCalled();
    });
  });

  describe("saveProductReviewCopyAction", () => {
    const stored = {
      locale: "en",
      localeConfirmed: true,
      title: "Beautiful",
      body: "Love it",
      translations: [{ locale: "pt", title: "Bela", body: "Adoro" }],
    };

    beforeEach(() => {
      mocks.findUnique.mockResolvedValue(stored);
      mocks.transaction.mockImplementation(async (run: (tx: unknown) => unknown) =>
        run({
          productReview: { findUnique: mocks.findUnique, update: mocks.reviewUpdate },
          productReviewTranslation: { upsert: mocks.translationUpsert },
        }),
      );
      mocks.reviewUpdate.mockResolvedValue({
        locale: "en",
        title: "Beautiful",
        body: "Edited",
        translations: stored.translations,
      });
      mocks.translationUpsert.mockResolvedValue({});
    });

    it("writes nothing when the saved copy no longer matches the base", async () => {
      await expect(
        saveProductReviewCopyAction({
          reviewId: "r1",
          copies: [
            {
              locale: "original",
              title: "Beautiful",
              body: "Edited",
              baseTitle: "Beautiful",
              baseBody: "Someone else",
            },
          ],
        }),
      ).resolves.toMatchObject({
        error: "This text was changed elsewhere. Check it and save again.",
        copy: { title: "Beautiful", body: "Love it" },
      });
      expect(mocks.transaction).toHaveBeenCalledTimes(1);
      expect(mocks.findUnique).toHaveBeenCalled();
      expect(mocks.reviewUpdate).not.toHaveBeenCalled();
    });

    it("rejects invalid save input before reading the review", async () => {
      await expect(
        saveProductReviewCopyAction({
          reviewId: "r1",
          copies: [
            {
              locale: "original",
              title: "Beautiful",
              body: "Edited",
              baseTitle: "Beautiful",
              baseBody: 12 as unknown as string,
            },
          ],
        }),
      ).resolves.toMatchObject({ error: expect.any(String) });
      expect(mocks.transaction).not.toHaveBeenCalled();
      expect(mocks.reviewUpdate).not.toHaveBeenCalled();
    });

    it("saves changed copy in one transaction", async () => {
      await expect(
        saveProductReviewCopyAction({
          reviewId: "r1",
          copies: [
            {
              locale: "original",
              title: "Beautiful",
              body: "Edited",
              baseTitle: "Beautiful",
              baseBody: "Love it",
            },
          ],
        }),
      ).resolves.toMatchObject({ success: expect.any(String) });
      expect(mocks.transaction).toHaveBeenCalledTimes(1);
      expect(mocks.reviewUpdate).toHaveBeenCalled();
      expect(mocks.revalidateStorefrontPath).toHaveBeenCalledWith("/products/lava-ring");
    });

    it("corrects a wrongly filed language inside the same transaction", async () => {
      mocks.findUnique.mockResolvedValue({
        locale: "pt",
        localeConfirmed: false,
        title: "",
        body: "Браслет очень понравился, ношу не снимая.",
        translations: [],
      });
      mocks.changeProductReviewLocaleInTx.mockResolvedValue([]);
      mocks.reviewUpdate.mockResolvedValue({
        locale: "ru",
        title: "",
        body: "Браслет очень понравился, ношу не снимая.",
        translations: [{ locale: "pt", title: "", body: "Gostei." }],
      });

      await saveProductReviewCopyAction({
        reviewId: "r1",
        copies: [
          {
            locale: "pt",
            title: "",
            body: "Gostei.",
            baseTitle: "",
            baseBody: "",
          },
        ],
      });
      expect(mocks.changeProductReviewLocaleInTx).toHaveBeenCalled();
      expect(mocks.transaction).toHaveBeenCalledTimes(1);
    });
  });

  it("publishes selected reviews when authenticated", async () => {
    const formData = new FormData();
    formData.set("status", "PUBLISHED");
    formData.append("ids", "r1");
    await expect(moderateProductReviewsAction(formData)).resolves.toMatchObject({
      updated: 1,
      success: expect.stringContaining("PUBLISHED"),
    });
    expect(mocks.setProductReviewStatus).toHaveBeenCalledWith({
      ids: ["r1"],
      status: "PUBLISHED",
      moderatedBy: "admin",
    });
  });

  it("saves moderation settings when authenticated", async () => {
    const formData = new FormData();
    // unchecked → false
    await expect(saveProductReviewsSettingsAction(formData)).resolves.toMatchObject({
      success: "Review settings saved.",
    });
    expect(mocks.setProductReviewsSettings).toHaveBeenCalledWith({
      moderationBeforePublish: false,
    });
  });

  it("surfaces Fill translations errors from the publish gate", async () => {
    const { ReviewPublishTranslationsError } = await import("@/lib/reviews/mutations");
    mocks.setProductReviewStatus.mockRejectedValue(
      new ReviewPublishTranslationsError(["pt", "ru"]),
    );
    const formData = new FormData();
    formData.set("status", "PUBLISHED");
    formData.append("ids", "r1");
    await expect(moderateProductReviewsAction(formData)).resolves.toMatchObject({
      error: "Fill translations: PT, RU",
    });
  });
});
