import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  changeProductReviewLocale: vi.fn(),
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
}));

vi.mock("@/lib/auth/admin-session", () => ({
  requireAdminSession: mocks.requireAdminSession,
}));
vi.mock("@/lib/reviews/site-locales", () => ({
  getReviewSiteLocales: async () => ["en", "pt", "ru"],
}));
vi.mock("@/lib/reviews/mutations", () => ({
  changeProductReviewLocale: mocks.changeProductReviewLocale,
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
    productReview: { findMany: mocks.findMany, findUnique: mocks.findUnique },
    reviewUploadEvent: { findMany: mocks.reviewUploadEventFindMany },
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/content/revalidate-storefront", () => ({
  revalidateStorefrontPath: mocks.revalidateStorefrontPath,
}));

import {
  changeProductReviewLocaleAction,
  moderateProductReviewsAction,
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

    it("corrects a wrongly filed original, then translates and saves", async () => {
      mocks.findUnique.mockResolvedValue(row);
      mocks.changeProductReviewLocale.mockResolvedValue([]);
      mocks.generateReviewTranslation.mockResolvedValue({ ok: true, title: "", body: "Gostei." });

      const saved = { locale: "pt", title: "", body: "Gostei." };
      await expect(translateProductReviewAction("r1", "pt")).resolves.toMatchObject({
        success: expect.stringContaining("Portuguese"),
        copy: { locale: "ru", translations: [saved] },
      });
      expect(mocks.changeProductReviewLocale).toHaveBeenCalledWith({ id: "r1", locale: "ru" });
      expect(mocks.changeProductReviewLocale.mock.invocationCallOrder[0]).toBeLessThan(
        mocks.generateReviewTranslation.mock.invocationCallOrder[0],
      );
      expect(mocks.upsertProductReviewTranslation).toHaveBeenCalledWith({ reviewId: "r1", ...saved });
      expect(mocks.revalidateStorefrontPath).toHaveBeenCalledWith("/products/lava-ring");
    });

    it("saves nothing when the translation fails, and keeps a confirmed language", async () => {
      mocks.findUnique.mockResolvedValue({ ...row, localeConfirmed: true });
      mocks.generateReviewTranslation.mockResolvedValue({ ok: false, message: "AI timed out" });
      await expect(translateProductReviewAction("r1", "en")).resolves.toEqual({
        error: "AI timed out",
        copy: { locale: "pt", translations: [] },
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
