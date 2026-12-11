import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getStorefrontLocales: vi.fn(),
  isAiContentEnabled: vi.fn(() => true),
  checkRateLimit: vi.fn(async () => ({ ok: true as const })),
  assertMonthlyBudgetAvailable: vi.fn(async () => ({ ok: true as const })),
  loadProduct: vi.fn(),
}));

vi.mock("@/lib/i18n/storefront-locale-cache", () => ({
  getStorefrontLocales: mocks.getStorefrontLocales,
}));

vi.mock("@/lib/ai/config", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ai/config")>();
  return {
    ...actual,
    isAiContentEnabled: mocks.isAiContentEnabled,
    isAiEditorPassEnabled: () => false,
    getAiContentModel: () => "test-model",
    getRateLimitOpts: () => ({ windowMs: 60_000, max: 100 }),
    estimateGenerationCeilingCostUsd: () => 0.01,
    estimateCostUsd: () => 0.01,
    GEMINI_TIMEOUT_MS: 30_000,
  };
});

vi.mock("@/lib/auth/rate-limit", () => ({
  checkRateLimit: mocks.checkRateLimit,
}));

vi.mock("@/lib/ai/product-content/budget", () => ({
  assertMonthlyBudgetAvailable: mocks.assertMonthlyBudgetAvailable,
  writeAiGenerationAudit: vi.fn(async () => undefined),
}));

vi.mock("@/lib/db", () => ({
  db: {
    product: {
      findUnique: (...args: unknown[]) => mocks.loadProduct(...args),
    },
  },
}));

import { generateProductContent } from "@/lib/ai/product-content/generate";
import { isRegisteredAiLocale } from "@/lib/ai/product-content/locales";

beforeEach(() => {
  mocks.getStorefrontLocales.mockReset();
  mocks.loadProduct.mockReset();
  mocks.getStorefrontLocales.mockResolvedValue([
    { code: "en", deletedAt: null },
    { code: "pt", deletedAt: null },
    { code: "es", deletedAt: null },
    { code: "xx", deletedAt: new Date() },
  ]);
});

describe("AI locale contract (registry)", () => {
  it("accepts any non-deleted registry locale code", () => {
    expect(isRegisteredAiLocale("es", ["en", "pt", "es"])).toBe(true);
    expect(isRegisteredAiLocale("fr", ["en", "pt", "es"])).toBe(false);
  });

  it("rejects unknown locales before calling the provider", async () => {
    const provider = {
      generateStructured: vi.fn(),
    };
    const result = await generateProductContent({
      productId: "p1",
      locales: ["zz"],
      actor: { username: "admin", sessionId: "s1" },
      provider: provider as never,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("invalid_output");
      expect(result.message.toLowerCase()).toMatch(/locale|unknown|registered/);
    }
    expect(provider.generateStructured).not.toHaveBeenCalled();
    expect(mocks.loadProduct).not.toHaveBeenCalled();
  });
});
