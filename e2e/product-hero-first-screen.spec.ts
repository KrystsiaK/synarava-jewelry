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
} from "./support/factories";
import { test } from "./support/fixtures";

/**
 * ProductHero first-screen fold: Add to cart must sit inside the viewport
 * without scroll. Wired in CI storefront-smoke (see .github/workflows/ci.yml).
 *
 * Viewports match the owner measurement matrix (incl. short 375×667).
 */
const FOLD_VIEWPORTS = [
  { width: 1280, height: 720, label: "1280x720" },
  { width: 1024, height: 768, label: "1024x768" },
  { width: 1440, height: 900, label: "1440x900" },
  { width: 1920, height: 1080, label: "1920x1080" },
  { width: 375, height: 667, label: "375x667" },
  { width: 375, height: 812, label: "375x812" },
] as const;

const GOLDEN_ROSE_SLUG = "golden-rose-necklace";
const E2E_ORIGIN = "http://127.0.0.1:3000";
const E2E_IMAGE = "/og-default.jpg";
const SCREENSHOT_DIR = "test-results/product-hero-first-screen";

const ADD_TO_CART_CTA =
  '[data-component="ProductHero"] [data-component="ProductPurchasePanel"] [data-component="AddToCartButton"] button, [data-component="ProductHero"] [data-component="ProductPurchasePanel"][data-pairing="kit"] [data-kit-ctas="stacked"] button, [data-component="ProductHero"] [data-component="ProductPurchasePanel"][data-pairing="kit"] [data-kit-ctas="stacked"] a';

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

async function enableAnnouncementBar() {
  await db.siteSetting.upsert({
    where: { key: "announcement-bar-v1" },
    update: {
      value: {
        enabled: true,
        threshold: { amount: "45.00", currencyCode: "EUR" },
        shopifySnapshot: null,
        shopifyObservationError: null,
        shopifyObservationSource: null,
        shopifyObservationWarning: null,
      },
    },
    create: {
      key: "announcement-bar-v1",
      value: {
        enabled: true,
        threshold: { amount: "45.00", currencyCode: "EUR" },
        shopifySnapshot: null,
        shopifyObservationError: null,
        shopifyObservationSource: null,
        shopifyObservationWarning: null,
      },
    },
  });
}

async function upsertGoldenRoseNecklace() {
  const existing = await db.product.findUnique({ where: { slug: GOLDEN_ROSE_SLUG } });
  const product =
    existing ??
    (await db.product.create({
      data: {
        slug: GOLDEN_ROSE_SLUG,
        sku: "GOLDEN-ROSE-NECKLACE",
        name: "Golden Rose Necklace",
        priceCents: 8900,
        status: "ACTIVE",
        visibility: "PUBLIC",
        publishedAt: new Date(),
        imageUrl: E2E_IMAGE,
        shortDescription: "A delicate golden rose for everyday light.",
      },
    }));

  await db.product.update({
    where: { id: product.id },
    data: {
      name: "Golden Rose Necklace",
      status: "ACTIVE",
      visibility: "PUBLIC",
      publishedAt: product.publishedAt ?? new Date(),
      imageUrl: product.imageUrl ?? E2E_IMAGE,
      shortDescription:
        product.shortDescription ?? "A delicate golden rose for everyday light.",
      priceCents: product.priceCents || 8900,
    },
  });

  const variantCount = await db.productVariant.count({ where: { productId: product.id } });
  if (variantCount === 0) {
    const variant = await createTestProductVariant(product.id, {
      sku: "GOLDEN-ROSE-NECKLACE-V",
      status: "ACTIVE",
      stockOnHand: 5,
      priceCents: 8900,
    });
    await db.productVariant.update({
      where: { id: variant.id },
      data: { shopifyVariantId: `gid://shopify/ProductVariant/golden-rose-${variant.id}` },
    });
  }

  return product;
}

async function createPairingFixture(runId: string) {
  const base = await createTestProduct(runId, {
    name: "Caprice Necklace Signature Strand",
    status: "ACTIVE",
    visibility: "PUBLIC",
    publishedAt: new Date(),
    imageUrl: E2E_IMAGE,
    priceCents: 4690,
    shortDescription: "A fine line of tiny pearls with one golden bead in the middle.",
    slugSuffix: "pair-base",
  });
  const addon = await createTestProduct(runId, {
    name: "Joy Charm",
    status: "ACTIVE",
    visibility: "PUBLIC",
    publishedAt: new Date(),
    imageUrl: E2E_IMAGE,
    priceCents: 1590,
    slugSuffix: "pair-addon",
  });

  const baseVariant = await createTestProductVariant(base.id, {
    sku: `${base.sku}-V`,
    status: "ACTIVE",
    stockOnHand: 5,
    priceCents: 4690,
  });
  const addonVariant = await createTestProductVariant(addon.id, {
    sku: `${addon.sku}-V`,
    status: "ACTIVE",
    stockOnHand: 5,
    priceCents: 1590,
  });
  await db.productVariant.update({
    where: { id: baseVariant.id },
    data: { shopifyVariantId: `gid://shopify/ProductVariant/e2e-fold-base-${runId}` },
  });
  await db.productVariant.update({
    where: { id: addonVariant.id },
    data: { shopifyVariantId: `gid://shopify/ProductVariant/e2e-fold-addon-${runId}` },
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

async function waitForFiniteAnimations(page: import("@playwright/test").Page) {
  await expect
    .poll(
      async () =>
        page.evaluate(() =>
          document.documentElement
            .getAnimations({ subtree: true })
            .filter((animation) => {
              if (animation.playState !== "running") return false;
              const iterations = animation.effect?.getComputedTiming().iterations;
              if (iterations === Infinity) return false;
              const target =
                animation.effect && "target" in animation.effect
                  ? (animation.effect as KeyframeEffect).target
                  : null;
              if (target instanceof Element && target.closest(".announcement-marquee")) {
                return false;
              }
              return true;
            }).length,
        ),
      { timeout: 5_000 },
    )
    .toBe(0);
}

async function measureCtaOverflow(
  page: import("@playwright/test").Page,
): Promise<{ bottom: number; viewportHeight: number; overflow: number }> {
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(async () => page.evaluate(() => window.scrollY)).toBe(0);

  const settle = { previous: null as number | null };
  await expect
    .poll(
      async () => {
        await page.evaluate(() => window.scrollTo(0, 0));
        const next = await page.locator(ADD_TO_CART_CTA).first().evaluate((node) =>
          Math.round(node.getBoundingClientRect().bottom),
        );
        const prior = settle.previous;
        const stable = prior != null && prior === next;
        settle.previous = next;
        return stable;
      },
      { timeout: 5_000 },
    )
    .toBe(true);

  const viewportHeight = await page.evaluate(() => window.innerHeight);
  const bottom = settle.previous!;
  return { bottom, viewportHeight, overflow: bottom - viewportHeight };
}

async function assertCtaInFold(
  page: import("@playwright/test").Page,
  viewport: (typeof FOLD_VIEWPORTS)[number],
  screenshotName?: string,
) {
  await page.setViewportSize({ width: viewport.width, height: viewport.height });
  await page.evaluate(() => window.scrollTo(0, 0));
  await waitForFiniteAnimations(page);

  const cta = page.locator(ADD_TO_CART_CTA).first();
  await expect(cta).toBeVisible();

  if (screenshotName) {
    await mkdir(SCREENSHOT_DIR, { recursive: true });
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/${screenshotName}`,
      fullPage: false,
    });
  }

  const { bottom, viewportHeight, overflow } = await measureCtaOverflow(page);
  expect(
    overflow,
    `${viewport.label}: Add to cart bottom ${bottom}px exceeds viewport ${viewportHeight}px by ${overflow}px`,
  ).toBeLessThanOrEqual(0);
  expect(bottom).toBeLessThanOrEqual(viewportHeight);
}

test.describe("ProductHero first screen", () => {
  test("Add to cart fits the first screen on golden-rose and pairing PDP", async ({
    page,
    runId,
  }) => {
    await enableAnnouncementBar();
    await upsertGoldenRoseNecklace();
    const { base, addon } = await createPairingFixture(runId);
    await seedPrivacyConsent(page);

    await page.goto(`/en/products/${GOLDEN_ROSE_SLUG}`);
    await expect(page.locator('[data-component="ProductHero"]')).toBeVisible();
    await expect(page.locator('[data-component="AnnouncementMarquee"]')).toBeVisible();

    for (const viewport of FOLD_VIEWPORTS) {
      const shot =
        viewport.label === "1280x720" || viewport.label === "1440x900"
          ? `golden-rose-${viewport.label}.png`
          : undefined;
      await assertCtaInFold(page, viewport, shot);
    }

    await page.goto(`/en/products/${base.slug}`);
    await expect(page.locator('[data-component="ProductHero"][data-pairing="true"]')).toBeVisible();
    await expect(page.locator('[data-component="ProductPairingCarousel"]')).toHaveCount(1);
    await page.locator('[data-component="ProductPairingCarousel"] button').first().click();
    await expect(page).toHaveURL(new RegExp(`[?&]with=${addon.slug}`));
    await expect(
      page.locator('[data-component="ProductPurchasePanel"][data-pairing="kit"]').first(),
    ).toBeVisible();

    for (const viewport of FOLD_VIEWPORTS) {
      const shot =
        viewport.label === "1280x720" || viewport.label === "1440x900"
          ? `pairing-${viewport.label}.png`
          : undefined;
      await assertCtaInFold(page, viewport, shot);
    }
  });
});
