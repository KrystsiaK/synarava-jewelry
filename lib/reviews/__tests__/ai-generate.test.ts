import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findUnique: vi.fn(), provider: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: { productReview: { findUnique: mocks.findUnique } } }));
vi.mock("@/lib/ai/config", () => ({
  estimateCostUsd: () => 0,
  GEMINI_TIMEOUT_MS: 1000,
  getAiContentModel: () => "test",
  getRateLimitOpts: () => ({}),
  isAiContentEnabled: () => true,
}));
vi.mock("@/lib/ai/product-content/budget", () => ({
  assertMonthlyBudgetAvailable: async () => ({ ok: true }),
  writeAiGenerationAudit: vi.fn(),
}));
vi.mock("@/lib/ai/product-content/provider", () => ({
  ContentProviderNotConfiguredError: class extends Error {},
  getContentProvider: () => mocks.provider,
}));
vi.mock("@/lib/auth/rate-limit", () => ({ checkRateLimit: async () => ({ ok: true }) }));
vi.mock("@/lib/reviews/site-locales", () => ({ getReviewSiteLocales: async () => ["en", "pt", "ru"] }));

import { generateReviewTranslation } from "@/lib/reviews/ai-generate";

const translate = () =>
  generateReviewTranslation({
    reviewId: "r1",
    targetLocale: "pt",
    actor: { username: "admin", sessionId: "s1" },
  });

function given(originalTitle: string, answer: { title: string; body: string }) {
  mocks.findUnique.mockResolvedValue({
    id: "r1",
    productId: "p1",
    locale: "ru",
    title: originalTitle,
    body: "Браслет очень понравился.",
  });
  mocks.provider.mockResolvedValue({
    json: answer,
    usage: { model: "test", inputTokens: 1, outputTokens: 1, latencyMs: 1 },
  });
}

describe("generateReviewTranslation titles", () => {
  beforeEach(() => vi.clearAllMocks());

  it("accepts an empty title when the buyer wrote none", async () => {
    given("", { title: "", body: "Gostei muito." });
    await expect(translate()).resolves.toEqual({ ok: true, title: "", body: "Gostei muito." });
  });

  it("drops a title the AI invented", async () => {
    given(" ", { title: "Pulseira linda", body: "Gostei muito." });
    await expect(translate()).resolves.toMatchObject({ ok: true, title: "" });
  });

  it("still fails when a real title comes back empty", async () => {
    given("Красиво", { title: "", body: "Gostei muito." });
    await expect(translate()).resolves.toMatchObject({ ok: false, code: "invalid_output" });
  });
});
