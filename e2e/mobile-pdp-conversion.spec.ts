import { mkdir } from "node:fs/promises";

import type { Prisma } from "@prisma/client";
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

const FOLD_VIEWPORT = { width: 390, height: 844, label: "390x844" } as const;
const MIN_MAIN_PHOTO_HEIGHT_PX = 300;
const E2E_ORIGIN = "http://127.0.0.1:3000";
const SCREENSHOT_DIR = "test-results/pdp-pr-screenshots";
/** Storefront gallery reads `commerceMedia` from extras.media (see catalog.ts); paths must be allowlisted/local. */
const E2E_GALLERY_IMAGE_PRIMARY = "/og-default.jpg";
const E2E_GALLERY_IMAGE_SECOND = "/e2e/gallery-b.jpg";
const DESKTOP_VIEWPORT = { width: 1280, height: 800 } as const;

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
    imageUrl: E2E_GALLERY_IMAGE_PRIMARY,
    priceCents: 6200,
    shortDescription: "A fine golden braid for everyday wear.",
  });
  const galleryMedia = [
    {
      id: `gid://shopify/MediaImage/e2e-mobile-pdp-a-${product.id}`,
      alt: "Front",
      preview: {
        image: {
          url: E2E_GALLERY_IMAGE_PRIMARY,
          width: 1200,
          height: 630,
        },
      },
    },
    {
      id: `gid://shopify/MediaImage/e2e-mobile-pdp-b-${product.id}`,
      alt: "Detail",
      preview: {
        image: {
          url: E2E_GALLERY_IMAGE_SECOND,
          width: 1200,
          height: 630,
        },
      },
    },
  ] as const;
  const priorExtras =
    product.extras && typeof product.extras === "object" && !Array.isArray(product.extras)
      ? { ...(product.extras as Record<string, unknown>) }
      : {};
  priorExtras["media"] = [...galleryMedia];

  await db.product.update({
    where: { id: product.id },
    data: {
      slug,
      extras: priorExtras as Prisma.InputJsonValue,
    },
  });

  const variant = await createTestProductVariant(product.id, {
    status: "ACTIVE",
    stockOnHand: 4,
    priceCents: 6200,
  });
  await db.productVariant.update({
    where: { id: variant.id },
    data: { shopifyVariantId: `gid://shopify/ProductVariant/e2e-mobile-pdp-${variant.id}` },
  });

  return slug;
}

type FoldMeasurement = {
  label: string;
  top: number;
  bottom: number;
  height: number;
};

async function measureBlocksAboveCta(
  page: import("@playwright/test").Page,
): Promise<{
  viewportHeight: number;
  scrollY: number;
  visualViewportOffsetTop: number;
  blocks: FoldMeasurement[];
  cta: FoldMeasurement | null;
}> {
  return page.evaluate(() => {
    const rect = (label: string, el: Element | null): FoldMeasurement[] => {
      if (!el) return [];
      const box = el.getBoundingClientRect();
      return [{
        label,
        top: Math.round(box.top),
        bottom: Math.round(box.bottom),
        height: Math.round(box.height),
      }];
    };

    const blocks: FoldMeasurement[] = [
      ...rect("nav header", document.querySelector("header.artifact-nav")),
      ...rect("announcement marquee", document.querySelector(".announcement-marquee")),
      ...rect("#main-content", document.getElementById("main-content")),
      ...rect("ProductDetail main", document.querySelector('main[data-component="ProductDetail"]')),
      ...rect("ProductHero", document.querySelector('[data-component="ProductHero"]')),
      ...rect("gallery section", document.querySelector('[data-component="ProductMediaGallery"]')),
      ...rect("gallery main image", document.querySelector('[data-component="ProductMediaGallery"] > div > button.order-1')),
      ...rect("gallery thumb strip", document.querySelector('[data-component="ProductMediaGallery"] > div > div.order-2')),
      ...rect("purchase panel", document.querySelector('[data-component="ProductHero"] [data-component="ProductPurchasePanel"]')),
      ...rect("panel price block", document.querySelector('[data-component="ProductHero"] [data-component="ProductPurchasePanel"] .mb-4, [data-component="ProductHero"] [data-component="ProductPurchasePanel"] .mb-3')),
      ...rect("hero breadcrumbs", document.querySelector('[data-component="ProductHero"] nav[aria-label="Breadcrumb"]')),
      ...rect("hero title", document.querySelector('[data-component="ProductHero"] [data-component="DisplayHeading"]')),
    ];

    const ctaEl = document.querySelector(
      '[data-component="ProductHero"] [data-component="ProductPurchasePanel"] [data-component="AddToCartButton"] button',
    );
    const ctaRect = ctaEl?.getBoundingClientRect();
    const cta = ctaRect
      ? {
          label: "add-to-cart",
          top: Math.round(ctaRect.top),
          bottom: Math.round(ctaRect.bottom),
          height: Math.round(ctaRect.height),
        }
      : null;

    return {
      viewportHeight: window.innerHeight,
      scrollY: Math.round(window.scrollY),
      visualViewportOffsetTop: Math.round(window.visualViewport?.offsetTop ?? 0),
      blocks,
      cta,
    };
  });
}

function logFoldDiagnostics(viewportLabel: string, data: Awaited<ReturnType<typeof measureBlocksAboveCta>>) {
  // eslint-disable-next-line no-console
  console.log(`[mobile-pdp fold ${viewportLabel}] ${JSON.stringify(data, null, 2)}`);
}

async function assertStorefrontStylesLoaded(page: import("@playwright/test").Page) {
  const stylesReady = await page.evaluate(() => {
    if (document.styleSheets.length === 0) {
      return { ok: false as const, detail: "document.styleSheets.length === 0" };
    }
    const fontFamily = getComputedStyle(document.body).fontFamily.toLowerCase();
    const hasStorefrontSans =
      fontFamily.includes("hanken") || (fontFamily.includes("sans") && !fontFamily.includes("times"));
    if (!hasStorefrontSans) {
      return { ok: false as const, detail: `body font-family: ${fontFamily}` };
    }
    return { ok: true as const, detail: fontFamily };
  });
  expect(stylesReady.ok, stylesReady.ok ? undefined : `CSS не загрузился (${stylesReady.detail})`).toBe(
    true,
  );
}

async function assertMobileGalleryLayout(page: import("@playwright/test").Page) {
  const mainImage = page.locator('[data-component="ProductMediaGallery"] > div > button.order-1');
  await expect(mainImage).toBeVisible();
  const mainBox = await mainImage.boundingBox();
  expect(mainBox).not.toBeNull();
  expect(mainBox!.height).toBeGreaterThanOrEqual(MIN_MAIN_PHOTO_HEIGHT_PX);

  const thumbStrip = page.locator('[data-component="ProductMediaGallery"] > div > div.order-2');
  await expect(thumbStrip).toBeVisible();
  const thumbButtons = thumbStrip.locator("button");
  await expect(thumbButtons).toHaveCount(2);
}

async function assertHeroCtaInFold(page: import("@playwright/test").Page) {
  await page.setViewportSize(FOLD_VIEWPORT);
  await assertStorefrontStylesLoaded(page);
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    document.getElementById("main-content")?.blur();
  });
  await expect.poll(async () => page.evaluate(() => window.scrollY)).toBe(0);

  await assertMobileGalleryLayout(page);

  await mkdir(SCREENSHOT_DIR, { recursive: true });
  await page.screenshot({ path: `${SCREENSHOT_DIR}/mobile-pdp-pr-build.png`, fullPage: false });
  await page.screenshot({
    path: `${SCREENSHOT_DIR}/390x844-no-pair.png`,
    fullPage: false,
  });

  const diagnostics = await measureBlocksAboveCta(page);
  logFoldDiagnostics(FOLD_VIEWPORT.label, diagnostics);

  const cta = page.locator(
    '[data-component="ProductHero"] [data-component="ProductPurchasePanel"] [data-component="AddToCartButton"] button',
  );
  await expect(cta).toBeVisible();
  const ctaBox = await cta.boundingBox();
  expect(ctaBox).not.toBeNull();
  expect(ctaBox!.y + ctaBox!.height).toBeLessThanOrEqual(FOLD_VIEWPORT.height + 1);
}

async function createPairedProductsFixture(runId: string) {
  const base = await createTestProduct(runId, {
    name: `E2E Pair Base ${runId}`,
    status: "ACTIVE",
    visibility: "PUBLIC",
    publishedAt: new Date(),
    imageUrl: E2E_GALLERY_IMAGE_PRIMARY,
    priceCents: 5000,
  });
  const addon = await createTestProduct(runId, {
    name: `E2E Pair Addon ${runId}`,
    status: "ACTIVE",
    visibility: "PUBLIC",
    publishedAt: new Date(),
    imageUrl: E2E_GALLERY_IMAGE_PRIMARY,
    priceCents: 2500,
  });

  const baseVariant = await createTestProductVariant(base.id, {
    sku: `${base.sku}-V`,
    status: "ACTIVE",
    stockOnHand: 5,
    priceCents: 5000,
  });
  const addonVariant = await createTestProductVariant(addon.id, {
    sku: `${addon.sku}-V`,
    status: "ACTIVE",
    stockOnHand: 5,
    priceCents: 2500,
  });

  await db.productVariant.update({
    where: { id: baseVariant.id },
    data: { shopifyVariantId: `gid://shopify/ProductVariant/e2e-base-${runId}` },
  });
  await db.productVariant.update({
    where: { id: addonVariant.id },
    data: { shopifyVariantId: `gid://shopify/ProductVariant/e2e-addon-${runId}` },
  });

  await db.productPairing.create({
    data: {
      baseProductId: base.id,
      addonProductId: addon.id,
      sortOrder: 0,
    },
  });

  return { base, addon };
}

async function heroCarouselAndCtaBoxes(page: import("@playwright/test").Page) {
  const carousel = page.locator(
    '[data-component="ProductHero"] [data-component="ProductPairingCarousel"]',
  );
  const cta = page
    .locator(
      '[data-component="ProductHero"] [data-component="ProductPurchasePanel"] [data-component="AddToCartButton"] button',
    )
    .first();
  await expect(carousel).toBeVisible();
  await expect(cta).toBeVisible();
  const carouselBox = await carousel.boundingBox();
  const ctaBox = await cta.boundingBox();
  expect(carouselBox).not.toBeNull();
  expect(ctaBox).not.toBeNull();
  return { carouselBox: carouselBox!, ctaBox: ctaBox! };
}

test.describe("mobile PDP conversion", () => {
  test("mobile PDP: gallery, CTA in fold at 390, compact cookie banner", async ({ page, runId }) => {
    const slug = await createMobilePdpFixture(runId, "golden-braid-chain-bracelet");
    await seedPrivacyConsent(page);
    await page.goto(`/pt/products/${slug}`);
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => window.scrollTo(0, 0));

    await assertHeroCtaInFold(page);

    const bannerSlug = await createMobilePdpFixture(runId, "golden-braid-banner-height");
    await page.context().clearCookies();
    await page.setViewportSize(FOLD_VIEWPORT);
    await page.goto(`/pt/products/${bannerSlug}`);
    const banner = page.locator('[data-slot="privacy-consent-banner"]');
    await expect(banner).toBeVisible();
    const bannerBox = await banner.boundingBox();
    expect(bannerBox).not.toBeNull();
    expect(bannerBox!.height).toBeLessThanOrEqual(FOLD_VIEWPORT.height * 0.35 + 1);
  });

  test("paired product: carousel below ATC on mobile, above on desktop", async ({
    page,
    runId,
  }) => {
    const { base } = await createPairedProductsFixture(runId);
    await seedPrivacyConsent(page);
    await mkdir(SCREENSHOT_DIR, { recursive: true });

    await page.setViewportSize(FOLD_VIEWPORT);
    await page.goto(`/en/products/${base.slug}`);
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(async () => page.evaluate(() => window.scrollY)).toBe(0);

    const mobile = await heroCarouselAndCtaBoxes(page);
    expect(mobile.ctaBox.y + mobile.ctaBox.height).toBeLessThanOrEqual(FOLD_VIEWPORT.height + 1);
    expect(mobile.carouselBox.y).toBeGreaterThanOrEqual(mobile.ctaBox.y + mobile.ctaBox.height - 1);
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/390x844-with-pair.png`,
      fullPage: false,
    });

    await page.setViewportSize(DESKTOP_VIEWPORT);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(async () => page.evaluate(() => window.scrollY)).toBe(0);

    const desktop = await heroCarouselAndCtaBoxes(page);
    expect(desktop.carouselBox.y + desktop.carouselBox.height).toBeLessThanOrEqual(
      desktop.ctaBox.y + 1,
    );
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/1280x800-with-pair.png`,
      fullPage: false,
    });
  });
});