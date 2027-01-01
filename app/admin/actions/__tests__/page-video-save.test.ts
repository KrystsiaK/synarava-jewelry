import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAdminSession: vi.fn(),
  findFirstPage: vi.fn(),
  findManyPage: vi.fn(),
  upsertPage: vi.fn(),
  upsertPageTranslation: vi.fn(),
  findSetting: vi.fn(),
  findAsset: vi.fn(),
  deleteAsset: vi.fn(),
  send: vi.fn(),
  createAuditLog: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/auth/admin-session", () => ({
  requireAdminSession: mocks.requireAdminSession,
  getCurrentAdminSession: mocks.requireAdminSession,
}));
vi.mock("@/lib/content/revalidate-storefront", () => ({
  revalidateStorefrontPath: vi.fn(),
  revalidateStorefrontTemplate: vi.fn(),
  revalidateStorefront: vi.fn(),
}));
vi.mock("@/lib/db", () => ({
  db: {
    page: {
      findFirst: mocks.findFirstPage,
      findMany: mocks.findManyPage,
      findUnique: vi.fn(),
      upsert: mocks.upsertPage,
      update: mocks.upsertPage,
    },
    pageTranslation: { upsert: mocks.upsertPageTranslation },
    siteSetting: { findUnique: mocks.findSetting },
    mediaAsset: {
      create: vi.fn(),
      findUnique: mocks.findAsset,
      deleteMany: mocks.deleteAsset,
    },
    auditLog: { create: mocks.createAuditLog },
  },
}));
vi.mock("@/lib/media/local-upload", () => ({ savePageImageUpload: vi.fn() }));
vi.mock("@/lib/s3", () => ({
  getS3: () => ({ send: mocks.send }),
  getS3Bucket: () => "synarava-media",
  getS3PublicUrl: (key: string) => `/media/${key}`,
}));
vi.mock("@/lib/i18n/admin-translation-locales", () => ({
  getAdminTranslationLocales: vi.fn().mockResolvedValue([]),
}));
vi.mock("@/lib/admin/locale-translation-upsert", () => ({
  upsertPageLocaleTranslation: vi.fn().mockResolvedValue({ localizedHandle: null }),
}));
vi.mock("@/lib/content/handle-redirects", () => ({
  recordLocalizedHandleRedirect: vi.fn(),
}));

import { savePageAction } from "@/app/admin/actions/pages";

const previousVideo = "/media/uploads/videos/pageHero/old-hero.mp4";
const nextVideo = "/media/uploads/videos/pageHero/new-hero.mp4";
const previousKey = "uploads/videos/pageHero/old-hero.mp4";

function homeForm(fields: Record<string, string> = {}) {
  const formData = new FormData();
  formData.set("pageId", "home-page");
  formData.set("slug", "home");
  formData.set("title", "Home");
  formData.set("workflowState", "PUBLISHED");
  for (const [key, value] of Object.entries(fields)) formData.set(key, value);
  return formData;
}

describe("savePageAction video fields", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAdminSession.mockResolvedValue({ username: "admin" });
    mocks.findFirstPage.mockResolvedValue({
      id: "home-page",
      slug: "home",
      title: "Home",
      excerpt: null,
      seoTitle: null,
      seoDescription: null,
      content: { heroVideo: previousVideo, heroImage: "/media/uploads/pages/hero.webp" },
      status: "PUBLISHED",
      visibility: "PUBLIC",
      shopifyPageId: null,
      translations: [],
    });
    mocks.findManyPage.mockResolvedValue([]);
    mocks.findSetting.mockResolvedValue({ value: { braceletFilm: "" } });
    mocks.upsertPage.mockResolvedValue({
      id: "home-page",
      createdAt: new Date("2026-01-01"),
      updatedAt: new Date("2026-01-02"),
      slug: "home",
      title: "Home",
      excerpt: null,
      content: {},
      status: "PUBLISHED",
      visibility: "PUBLIC",
      translations: [],
    });
    mocks.findAsset.mockResolvedValue({
      id: "asset-1",
      _count: {
        productPrimaryFor: 0,
        collectionHeroFor: 0,
        collectionCoverFor: 0,
        productMedia: 0,
      },
    });
    mocks.send.mockResolvedValue({});
    mocks.deleteAsset.mockResolvedValue({ count: 1 });
    mocks.createAuditLog.mockResolvedValue({});
  });

  it("rejects a foreign video URL and leaves the current video", async () => {
    const result = await savePageAction(homeForm({
      heroVideo: "https://evil.example/clip.mp4",
    }));

    expect(result.error).toMatch(/video/i);
    expect(mocks.upsertPage).not.toHaveBeenCalled();
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it("keeps the old video when the page save fails", async () => {
    mocks.upsertPage.mockRejectedValue(new Error("write failed"));

    await expect(savePageAction(homeForm({ heroVideo: nextVideo }))).rejects.toThrow("write failed");
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it("deletes the replaced file only after the page save succeeds", async () => {
    const order: string[] = [];
    mocks.upsertPage.mockImplementation(async () => {
      order.push("save");
      return {
        id: "home-page",
        createdAt: new Date("2026-01-01"),
        updatedAt: new Date("2026-01-02"),
        slug: "home",
        title: "Home",
        excerpt: null,
        content: { heroVideo: nextVideo },
        status: "PUBLISHED",
        visibility: "PUBLIC",
        translations: [],
      };
    });
    mocks.send.mockImplementation(async () => {
      order.push("delete");
      return {};
    });

    const result = await savePageAction(homeForm({ heroVideo: nextVideo }));

    expect(result.success).toBe("Page updated.");
    expect(order).toEqual(["save", "delete"]);
    expect(mocks.send.mock.calls[0]?.[0]?.input?.Key).toBe(previousKey);
  });

  it("keeps a successful save when unused-file cleanup fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.send.mockRejectedValue(new Error("storage down"));

    const result = await savePageAction(homeForm({ heroVideo: nextVideo }));

    expect(result.success).toBe("Page updated.");
    expect(result.error).toBeUndefined();
    expect(mocks.revalidatePath).toHaveBeenCalled();
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it("does not delete a replaced file that another page still uses", async () => {
    mocks.findManyPage.mockResolvedValue([
      { content: { heroVideo: previousVideo } },
    ]);

    await savePageAction(homeForm({ heroVideo: nextVideo }));

    expect(mocks.send).not.toHaveBeenCalled();
  });
});
