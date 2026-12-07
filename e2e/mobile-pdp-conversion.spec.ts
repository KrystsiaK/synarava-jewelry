import { expect } from "@playwright/test";

import {
  createTestProduct,
  createTestProductVariant,
  db,
  testDataPrefix,
} from "./support/factories";
import { test } from "./support/fixtures";

const MOBILE_VIEWPORT = { width: 390, height: 844 };

async function dismissCookies(page: import("@playwright/test").Page) {
  const accept = page.getByRole("button", { name: /Accept all|Aceitar todos/i });
  if (await accept.isVisible().catch(() => false)) {
    await accept.click();
    await expect(page.locator('[data-slot="privacy-consent-banner"]')).toHaveCount(0);
  }
}

test.describe("mobile PDP conversion", () => {
  test("purchase CTA visible without scroll after cookies dismissed", async ({
    page,
    runId,
  }) => {
    const prefix = testDataPrefix(runId);
    const slug = `${prefix}-golden-braid-chain-bracelet`;
    const product = await createTestProduct(runId, {
      name: "Golden Braid Chain Bracelet",
      slugSuffix: "golden-braid-chain-bracelet",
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

    await page.setViewportSize(MOBILE_VIEWPORT);
    await page.goto(`/pt/products/${slug}`);
    await dismissCookies(page);

    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(async () => page.evaluate(() => window.scrollY)).toBe(0);

    const cta = page.locator('[data-slot="primary-purchase-cta"] button').first();
    await expect(cta).toBeVisible();
    const box = await cta.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y + box!.height).toBeLessThanOrEqual(MOBILE_VIEWPORT.height + 1);
    await expect(page.locator('[data-slot="mobile-purchase-sticky"]')).toHaveCount(0);
  });

  test("sticky CTA stays hidden while cookie banner is open", async ({ page, runId }) => {
    const prefix = testDataPrefix(runId);
    const slug = `${prefix}-golden-braid-chain-bracelet-2`;
    const product = await createTestProduct(runId, {
      name: "Golden Braid Two",
      slugSuffix: "golden-braid-2",
      status: "ACTIVE",
      visibility: "PUBLIC",
      publishedAt: new Date(),
      imageUrl: "https://placehold.co/800x1000/png",
      priceCents: 6200,
    });
    await db.product.update({ where: { id: product.id }, data: { slug } });
    const variant = await createTestProductVariant(product.id, {
      status: "ACTIVE",
      stockOnHand: 4,
    });
    await db.productVariant.update({
      where: { id: variant.id },
      data: { shopifyVariantId: `gid://shopify/ProductVariant/e2e-golden2-${runId}` },
    });

    await page.setViewportSize(MOBILE_VIEWPORT);
    await page.goto(`/pt/products/${slug}`);
    await expect(page.locator('[data-slot="privacy-consent-banner"]')).toBeVisible();

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(page.locator('[data-slot="mobile-purchase-sticky"]')).toHaveCount(0);

    const banner = page.locator('[data-slot="privacy-consent-banner"]');
    const bannerBox = await banner.boundingBox();
    expect(bannerBox).not.toBeNull();
    expect(bannerBox!.height).toBeLessThanOrEqual(MOBILE_VIEWPORT.height * 0.35 + 4);
  });

  test("pairing toggle updates URL without document navigation", async ({ page, runId }) => {
    const base = await createTestProduct(runId, {
      name: `Golden Base ${runId}`,
      status: "ACTIVE",
      visibility: "PUBLIC",
      publishedAt: new Date(),
      imageUrl: "https://placehold.co/800x1000/png",
      priceCents: 5000,
    });
    const addon = await createTestProduct(runId, {
      name: `Golden Addon ${runId}`,
      status: "ACTIVE",
      visibility: "PUBLIC",
      publishedAt: new Date(),
      imageUrl: "https://placehold.co/600x600/png",
      priceCents: 2500,
    });

    const baseVariant = await createTestProductVariant(base.id, {
      status: "ACTIVE",
      stockOnHand: 3,
    });
    const addonVariant = await createTestProductVariant(addon.id, {
      status: "ACTIVE",
      stockOnHand: 3,
    });
    await db.productVariant.update({
      where: { id: baseVariant.id },
      data: { shopifyVariantId: `gid://shopify/ProductVariant/e2e-mb-base-${runId}` },
    });
    await db.productVariant.update({
      where: { id: addonVariant.id },
      data: { shopifyVariantId: `gid://shopify/ProductVariant/e2e-mb-addon-${runId}` },
    });
    await db.productPairing.create({
      data: { baseProductId: base.id, addonProductId: addon.id, sortOrder: 0 },
    });

    let documentRequests = 0;
    await page.route("**/products/**", async (route) => {
      if (route.request().resourceType() === "document") {
        documentRequests += 1;
      }
      await route.continue();
    });

    await page.setViewportSize(MOBILE_VIEWPORT);
    await page.goto(`/pt/products/${base.slug}`);
    await dismissCookies(page);
    documentRequests = 0;

    const carousel = page.locator('[data-component="ProductPairingCarousel"]');
    await expect(carousel).toBeVisible();
    await carousel.getByRole("button").first().click();

    await expect(page).toHaveURL(new RegExp(`[?&]with=${addon.slug}`));
    expect(documentRequests).toBe(0);
  });
});