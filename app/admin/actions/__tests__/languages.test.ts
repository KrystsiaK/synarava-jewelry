import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAdminSession: vi.fn(),
  restoreStorefrontLanguage: vi.fn(),
  writeAuditLog: vi.fn(),
  revalidatePath: vi.fn(),
  invalidateStorefrontLocaleCache: vi.fn(),
}));

vi.mock("@/lib/auth/admin-session", () => ({
  requireAdminSession: mocks.requireAdminSession,
}));
vi.mock("@/lib/i18n/language-lifecycle", () => ({
  addStorefrontLanguage: vi.fn(),
  deleteStorefrontLanguageData: vi.fn(),
  enableStorefrontLanguageInShopify: vi.fn(),
  exportStorefrontLanguage: vi.fn(),
  hideStorefrontLanguage: vi.fn(),
  restoreStorefrontLanguage: mocks.restoreStorefrontLanguage,
}));
vi.mock("@/app/admin/actions/shared", () => ({
  writeAuditLog: mocks.writeAuditLog,
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/i18n/storefront-locale-cache", () => ({
  invalidateStorefrontLocaleCache: mocks.invalidateStorefrontLocaleCache,
}));
vi.mock("@/lib/i18n/language-bundle", () => ({
  importLanguageBundle: vi.fn(),
  previewLanguageBundleImport: vi.fn(),
  verifyLanguageBundle: vi.fn(),
}));
vi.mock("@/lib/shopify/shop-locales-cache", () => ({
  invalidateShopifyShopLocalesCache: vi.fn(),
}));

import { publishLanguageAction, restoreLanguageAction } from "../languages";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAdminSession.mockResolvedValue({ username: "admin" });
  mocks.restoreStorefrontLanguage.mockResolvedValue({ success: "Published ru." });
});

describe("publishLanguageAction", () => {
  it("reuses restoreStorefrontLanguage and audits like restoreLanguageAction", async () => {
    const result = await publishLanguageAction("ru");

    expect(mocks.requireAdminSession).toHaveBeenCalled();
    expect(mocks.restoreStorefrontLanguage).toHaveBeenCalledWith("ru");
    expect(mocks.writeAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "LANGUAGE_PUBLISH",
        entityType: "STOREFRONT_LOCALE",
        entityId: "ru",
        after: { status: "PUBLISHED" },
      }),
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin", "layout");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/translations");
    expect(mocks.invalidateStorefrontLocaleCache).toHaveBeenCalled();
    expect(result).toEqual({ success: "Published ru." });
  });

  it("does not audit or revalidate when publish fails", async () => {
    mocks.restoreStorefrontLanguage.mockResolvedValue({
      error: "Deleted locale data must be imported before restore.",
    });

    const result = await publishLanguageAction("de");

    expect(result.error).toMatch(/deleted/i);
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});

describe("restoreLanguageAction", () => {
  it("still restores through restoreStorefrontLanguage", async () => {
    mocks.restoreStorefrontLanguage.mockResolvedValue({ success: "Restored and published de." });
    const result = await restoreLanguageAction("de");
    expect(mocks.restoreStorefrontLanguage).toHaveBeenCalledWith("de");
    expect(result.success).toMatch(/Restored/);
  });
});
