import { mkdir, writeFile } from "node:fs/promises";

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
 * without scroll — with announcement marquee ON and OFF (prod often has it
 * disabled). Wired in CI storefront-smoke (see .github/workflows/ci.yml).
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

const ANNOUNCEMENT_STATES = [
  { enabled: true, label: "marquee-on" },
  { enabled: false, label: "marquee-off" },
] as const;

const GOLDEN_ROSE_SLUG = "golden-rose-necklace";
const GOLDEN_ROSE_TITLE = "Golden Rose Necklace";
/**
 * Prod /en/products/golden-rose-necklace (read-only fetch 2026-12-08):
 * shortDescription is empty; the hero summary is truncateText(plain(description), 220).
 * Stub the same length/content so fold e2e cannot go green on a one-line teaser.
 */
const GOLDEN_ROSE_SHORT_DESCRIPTION =
  "A small gold rose rests at the centre of the collarbone, its petals folded one over another in soft layers. The light moves across the curves and settles in the folds, so the flower looks different with every turn…";
const GOLDEN_ROSE_DESCRIPTION =
  "<p></p>\r\n<p>A small gold rose rests at the centre of the collarbone, its petals folded one over another in soft layers. The light moves across the curves and settles in the folds, so the flower looks different with every turn of the head.</p>\r\n<p>The surface plays two notes: a velvety satin on the petals and a brighter glow along their edges. Worn every day, it becomes a personal detail that sits close to the skin and starts to feel like part of you.</p>\r\n<p>It looks natural over a white tee, a high-neck knit, a linen shirt or a simple dress, and it pairs well with the Golden Rose Stud Earrings for a quiet matching pair. The shade of the gold and the steel can look slightly different depending on the light and on screen settings, which is part of how metal naturally behaves.</p>";
const E2E_ORIGIN = "http://127.0.0.1:3000";
const E2E_IMAGE = "/og-default.jpg";
const SCREENSHOT_DIR = "test-results/product-hero-first-screen";
const MARGIN_REPORT_PATH = `${SCREENSHOT_DIR}/margins.json`;

const ADD_TO_CART_CTA =
  '[data-component="ProductHero"] [data-component="ProductPurchasePanel"] [data-component="AddToCartButton"] button, [data-component="ProductHero"] [data-component="ProductPurchasePanel"][data-pairing="kit"] [data-kit-ctas="stacked"] button, [data-component="ProductHero"] [data-component="ProductPurchasePanel"][data-pairing="kit"] [data-kit-ctas="stacked"] a';

type MarginRow = {
  announcement: "on" | "off";
  product: "golden-rose" | "pairing";
  viewport: string;
  /** vh − CTA bottom; positive = room above fold. */
  marginPx: number;
};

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

async function setAnnouncementBar(enabled: boolean) {
  await db.siteSetting.upsert({
    where: { key: "announcement-bar-v1" },
    update: {
      value: {
        enabled,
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
        enabled,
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
        name: GOLDEN_ROSE_TITLE,
        priceCents: 8900,
        status: "ACTIVE",
        visibility: "PUBLIC",
        publishedAt: new Date(),
        imageUrl: E2E_IMAGE,
        shortDescription: GOLDEN_ROSE_SHORT_DESCRIPTION,
        description: GOLDEN_ROSE_DESCRIPTION,
      },
    }));

  await db.product.update({
    where: { id: product.id },
    data: {
      name: GOLDEN_ROSE_TITLE,
      status: "ACTIVE",
      visibility: "PUBLIC",
      publishedAt: product.publishedAt ?? new Date(),
      imageUrl: product.imageUrl ?? E2E_IMAGE,
      // Always overwrite — a stale one-line teaser made this fold suite green on staging while prod overflowed.
      shortDescription: GOLDEN_ROSE_SHORT_DESCRIPTION,
      description: GOLDEN_ROSE_DESCRIPTION,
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
): Promise<{ bottom: number; viewportHeight: number; overflow: number; marginPx: number }> {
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
  const overflow = bottom - viewportHeight;
  return { bottom, viewportHeight, overflow, marginPx: viewportHeight - bottom };
}

async function assertCtaInFold(
  page: import("@playwright/test").Page,
  viewport: (typeof FOLD_VIEWPORTS)[number],
  meta: { announcement: "on" | "off"; product: "golden-rose" | "pairing" },
  margins: MarginRow[],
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

  const { bottom, viewportHeight, overflow, marginPx } = await measureCtaOverflow(page);
  margins.push({
    announcement: meta.announcement,
    product: meta.product,
    viewport: viewport.label,
    marginPx,
  });
  // +1px matches mobile-pdp-conversion fold tolerance (subpixel / rounding).
  expect(
    overflow,
    `${meta.announcement}/${meta.product}/${viewport.label}: Add to cart bottom ${bottom}px exceeds viewport ${viewportHeight}px by ${overflow}px`,
  ).toBeLessThanOrEqual(1);
  expect(bottom).toBeLessThanOrEqual(viewportHeight + 1);
}

test.describe("ProductHero first screen", () => {
  test("Add to cart fits the first screen with marquee on and off", async ({
    page,
    runId,
  }) => {
    await upsertGoldenRoseNecklace();
    const { base } = await createPairingFixture(runId);
    await seedPrivacyConsent(page);

    const margins: MarginRow[] = [];

    for (const state of ANNOUNCEMENT_STATES) {
      await setAnnouncementBar(state.enabled);
      const announcement = state.enabled ? "on" : "off";

      await page.goto(`/en/products/${GOLDEN_ROSE_SLUG}`);
      await expect(page.locator('[data-component="ProductHero"]')).toBeVisible();
      if (state.enabled) {
        await expect(page.locator('[data-component="AnnouncementMarquee"]')).toBeVisible();
      } else {
        await expect(page.locator('[data-component="AnnouncementMarquee"]')).toHaveCount(0);
      }

      for (const viewport of FOLD_VIEWPORTS) {
        const shot =
          state.enabled && (viewport.label === "1280x720" || viewport.label === "1440x900")
            ? `golden-rose-${viewport.label}.png`
            : undefined;
        await assertCtaInFold(
          page,
          viewport,
          { announcement, product: "golden-rose" },
          margins,
          shot,
        );
      }

      await page.goto(`/en/products/${base.slug}`);
      await expect(page.locator('[data-component="ProductHero"][data-pairing="true"]')).toBeVisible();
      await expect(page.locator('[data-component="ProductPairingCarousel"]')).toHaveCount(1);
      if (state.enabled) {
        await expect(page.locator('[data-component="AnnouncementMarquee"]')).toBeVisible();
      } else {
        await expect(page.locator('[data-component="AnnouncementMarquee"]')).toHaveCount(0);
      }
      // Fold check: data-pairing="true" with base Add to cart (carousel visible).
      // Kit CTA fold at 1440×900 remains covered by product-pairings.spec.ts.

      for (const viewport of FOLD_VIEWPORTS) {
        const shot =
          state.enabled && (viewport.label === "1280x720" || viewport.label === "1440x900")
            ? `pairing-${viewport.label}.png`
            : undefined;
        await assertCtaInFold(
          page,
          viewport,
          { announcement, product: "pairing" },
          margins,
          shot,
        );
      }
    }

    await mkdir(SCREENSHOT_DIR, { recursive: true });
    await writeFile(MARGIN_REPORT_PATH, `${JSON.stringify(margins, null, 2)}\n`);
    // eslint-disable-next-line no-console
    console.log(`[product-hero-first-screen margins] ${JSON.stringify(margins)}`);
  });
});
