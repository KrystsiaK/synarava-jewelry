import { mkdir } from "node:fs/promises";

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

    const cta = page.locator('[data-component="ProductPurchasePanel"] [data-component="AddToCartButton"] button').first();
    await expect(cta).toBeVisible();
    const box = await cta.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y + box!.height).toBeLessThanOrEqual(MOBILE_VIEWPORT.height + 1);
  });

  test("cookie banner stays compact on mobile", async ({ page, runId }) => {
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
    await expect(
      page.locator('[data-component="ProductPurchasePanel"][data-pairing="kit"]'),
    ).toBeVisible();
  });
});

const PR_SCREENSHOT_SLUGS = {
  bracelet: "golden-braid-chain-bracelet",
  necklace: "caprice-necklace",
} as const;

async function seedPrScreenshotProducts(runId: string) {
  await db.product.deleteMany({
    where: { slug: { in: [PR_SCREENSHOT_SLUGS.bracelet, PR_SCREENSHOT_SLUGS.necklace, "ci-pdp-pendant-charm"] } },
  });

  const bracelet = await db.product.create({
    data: {
      slug: PR_SCREENSHOT_SLUGS.bracelet,
      sku: `CI-PDP-BRACELET-${runId}`,
      name: "Golden Braid Chain Bracelet",
      priceCents: 6200,
      status: "ACTIVE",
      visibility: "PUBLIC",
      publishedAt: new Date(),
      imageUrl: "https://placehold.co/800x1000/png",
      shortDescription: "Fine golden braid for everyday wear.",
    },
  });
  const braceletVariant = await createTestProductVariant(bracelet.id, {
    status: "ACTIVE",
    stockOnHand: 4,
    priceCents: 6200,
  });
  await db.productVariant.update({
    where: { id: braceletVariant.id },
    data: { shopifyVariantId: `gid://shopify/ProductVariant/ci-pdp-bracelet-${runId}` },
  });

  const necklace = await db.product.create({
    data: {
      slug: PR_SCREENSHOT_SLUGS.necklace,
      sku: `CI-PDP-NECKLACE-${runId}`,
      name: "Caprice Necklace",
      priceCents: 4690,
      status: "ACTIVE",
      visibility: "PUBLIC",
      publishedAt: new Date(),
      imageUrl: "https://placehold.co/800x1000/png",
      shortDescription: "Caprice strand for pairing screenshots.",
    },
  });
  const necklaceVariant = await createTestProductVariant(necklace.id, {
    status: "ACTIVE",
    stockOnHand: 4,
    priceCents: 4690,
  });
  await db.productVariant.update({
    where: { id: necklaceVariant.id },
    data: { shopifyVariantId: `gid://shopify/ProductVariant/ci-pdp-necklace-${runId}` },
  });

  const pendant = await db.product.create({
    data: {
      slug: "ci-pdp-pendant-charm",
      sku: `CI-PDP-PENDANT-${runId}`,
      name: "Pendant Charm",
      priceCents: 1590,
      status: "ACTIVE",
      visibility: "PUBLIC",
      publishedAt: new Date(),
      imageUrl: "https://placehold.co/600x600/png",
    },
  });
  const pendantVariant = await createTestProductVariant(pendant.id, {
    status: "ACTIVE",
    stockOnHand: 3,
    priceCents: 1590,
  });
  await db.productVariant.update({
    where: { id: pendantVariant.id },
    data: { shopifyVariantId: `gid://shopify/ProductVariant/ci-pdp-pendant-${runId}` },
  });

  await db.productPairing.create({
    data: { baseProductId: necklace.id, addonProductId: pendant.id, sortOrder: 0 },
  });

  return { bracelet, necklace, pendant };
}

test.describe("capture PR PDP screenshots", () => {
  test.skip(() => !process.env.CAPTURE_PDP_PR_SCREENSHOTS, "CAPTURE_PDP_PR_SCREENSHOTS=1 only");

  test("write viewport PNGs for PR body", async ({ page, runId }) => {
    const phase = process.env.PDP_PR_SCREENSHOT_PHASE ?? "after";
    const outDir = `${process.env.PDP_SCREENSHOT_DIR ?? "test-results/pdp-pr-screenshots"}/${phase}`;
    await mkdir(outDir, { recursive: true });
    await seedPrScreenshotProducts(runId);

    const shots = [
      { slug: PR_SCREENSHOT_SLUGS.bracelet, withPendant: false, label: "golden-braid-chain-bracelet" },
      { slug: PR_SCREENSHOT_SLUGS.necklace, withPendant: true, label: "caprice-necklace" },
    ] as const;

    const viewports = [
      { tag: "mobile-390x844", width: 390, height: 844 },
      { tag: "desktop-1440x900", width: 1440, height: 900 },
    ] as const;

    for (const shot of shots) {
      for (const vp of viewports) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        const path = shot.withPendant
          ? `/pt/products/${shot.slug}?with=ci-pdp-pendant-charm`
          : `/pt/products/${shot.slug}`;
        await page.goto(path);
        await dismissCookies(page);
        await page.evaluate(() => window.scrollTo(0, 0));
        if (shot.withPendant) {
          await expect(
            page.locator('[data-component="ProductPurchasePanel"][data-pairing="kit"]'),
          ).toBeVisible();
        }
        await page.screenshot({
          path: `${outDir}/${phase}-${shot.label}-${vp.tag}.png`,
          fullPage: false,
        });
      }
    }
  });
});