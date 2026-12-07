import { mkdir } from "node:fs/promises";

import { expect } from "@playwright/test";

import {
  createPrivacyConsent,
  PRIVACY_CONSENT_COOKIE,
  serializePrivacyConsent,
} from "@/lib/privacy/consent";

import {
  createTestProduct,
  createTestProductVariant,
  db,
  testDataPrefix,
} from "./support/factories";
import { test } from "./support/fixtures";

const MOBILE_VIEWPORT = { width: 390, height: 844 };
const E2E_ORIGIN = "http://127.0.0.1:3000";
const SCREENSHOT_DIR = "test-results/pdp-pr-screenshots";

async function seedPrivacyConsent(page: import("@playwright/test").Page) {
  await page.context().addCookies([
    {
      name: PRIVACY_CONSENT_COOKIE,
      value: serializePrivacyConsent(
        createPrivacyConsent({ preferences: true, analytics: false, marketing: false }),
      ),
      url: E2E_ORIGIN,
    },
  ]);
}

async function createMobilePdpFixture(runId: string, slugSuffix: string) {
  const prefix = testDataPrefix(runId);
  const slug = `${prefix}-${slugSuffix}`;
  const product = await createTestProduct(runId, {
    name: "Golden Braid Chain Bracelet",
    slugSuffix,
    status: "ACTIVE",
    visibility: "PUBLIC",
    publishedAt: new Date(),
    imageUrl: "https://placehold.co/800x1000/png",
    priceCents: 6200,
    shortDescription: "A fine golden braid for everyday wear.",
  });
  await db.product.update({ where: { id: product.id }, data: { slug } });

  const variant = await createTestProductVariant(product.id, {
    status: "ACTIVE",
    stockOnHand: 4,
    priceCents: 6200,
  });
  await db.productVariant.update({
    where: { id: variant.id },
    data: { shopifyVariantId: `gid://shopify/ProductVariant/e2e-golden-${runId}` },
  });

  return slug;
}

test.describe("mobile PDP conversion", () => {
  test("mobile PDP: CTA in fold, compact cookie banner, screenshot", async ({ page, runId }) => {
    const slug = await createMobilePdpFixture(runId, "golden-braid-chain-bracelet");
    await page.setViewportSize(MOBILE_VIEWPORT);

    await seedPrivacyConsent(page);
    await page.goto(`/pt/products/${slug}`);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(async () => page.evaluate(() => window.scrollY)).toBe(0);

    const cta = page
      .locator('[data-component="ProductPurchasePanel"] [data-component="AddToCartButton"] button')
      .first();
    await expect(cta).toBeVisible();
    const ctaBox = await cta.boundingBox();
    expect(ctaBox).not.toBeNull();
    expect(ctaBox!.y + ctaBox!.height).toBeLessThanOrEqual(MOBILE_VIEWPORT.height + 1);

    await mkdir(SCREENSHOT_DIR, { recursive: true });
    await page.screenshot({ path: `${SCREENSHOT_DIR}/mobile-pdp-pr-build.png`, fullPage: true });

    const bannerSlug = await createMobilePdpFixture(runId, "golden-braid-banner-height");
    await page.context().clearCookies();
    await page.goto(`/pt/products/${bannerSlug}`);
    const banner = page.locator('[data-slot="privacy-consent-banner"]');
    await expect(banner).toBeVisible();
    const bannerBox = await banner.boundingBox();
    expect(bannerBox).not.toBeNull();
    expect(bannerBox!.height).toBeLessThanOrEqual(MOBILE_VIEWPORT.height * 0.35 + 1);
  });
});