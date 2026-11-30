import { expect } from "@playwright/test";

import {
  createTestProduct,
  createTestProductVariant,
  db,
} from "./support/factories";
import { test } from "./support/fixtures";

/**
 * Shopify mocked: POST /api/cart/items is fulfilled locally — no Storefront API.
 * Wired in CI alongside smoke (see .github/workflows/ci.yml).
 *
 * Not covered here: admin Pairs tab UI (create/upload/reorder) — CI smoke has no
 * admin session. Pairing rows are seeded via Prisma; this asserts storefront
 * carousel → kit cart payload on both product pages.
 */
test.describe("product pairings", () => {
  test("create link → both PDPs → select → kit cart request", async ({
    page,
    runId,
  }) => {
    const base = await createTestProduct(runId, {
      name: `E2E Pair Base ${runId}`,
      status: "ACTIVE",
      visibility: "PUBLIC",
      publishedAt: new Date(),
      imageUrl: "https://placehold.co/800x1000/png",
      priceCents: 5000,
    });
    const addon = await createTestProduct(runId, {
      name: `E2E Pair Addon ${runId}`,
      status: "ACTIVE",
      visibility: "PUBLIC",
      publishedAt: new Date(),
      imageUrl: "https://placehold.co/800x1000/png",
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

    let kitBody: unknown = null;
    await page.route("**/api/cart/items", async (route) => {
      if (route.request().method() !== "POST") {
        await route.continue();
        return;
      }
      kitBody = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          count: 2,
          warnings: [],
          ecommerce: { currency: "EUR", value: 75, items: [] },
        }),
      });
    });

    await page.goto(`/en/products/${base.slug}`);
    const carousel = page.locator('[data-component="ProductPairingCarousel"]');
    await expect(carousel).toHaveCount(1);
    await expect(carousel).toBeVisible();
    await carousel.getByRole("button").first().click();
    await expect(page).toHaveURL(new RegExp(`[?&]with=${addon.slug}`));

    const kitPanel = page.locator('[data-component="ProductPurchasePanel"][data-pairing="kit"]').first();
    await expect(kitPanel.locator('[data-kit-ctas="stacked"]')).toBeVisible();

    await kitPanel
      .getByRole("button", { name: /Add set|Добавить комплект|Adicionar conjunto|Set hinzufügen|Ajouter le set|Dodaj komplet/i })
      .click();

    await expect.poll(() => kitBody).not.toBeNull();
    expect(kitBody).toMatchObject({
      lines: expect.arrayContaining([
        expect.objectContaining({ productSlug: base.slug }),
        expect.objectContaining({ productSlug: addon.slug }),
      ]),
    });
    expect((kitBody as { lines: unknown[] }).lines).toHaveLength(2);

    await page.goto(`/en/products/${addon.slug}`);
    await expect(page.locator('[data-component="ProductPairingCarousel"]')).toHaveCount(1);
  });

  test("4 charms + two-line title fit CTAs inside 1440×900 without scroll", async ({
    page,
    runId,
  }) => {
    // Real failure mode: announcement bar ON (CI used to pass with bar off).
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

    // Display name stays a real two-line stress case (max-w-[16ch] hero).
    // Do not append runId — that wraps into 4–5 lines and no longer matches the fold bug.
    const base = await createTestProduct(runId, {
      name: "Caprice Necklace Signature Strand",
      status: "ACTIVE",
      visibility: "PUBLIC",
      publishedAt: new Date(),
      imageUrl: "https://placehold.co/800x1000/png",
      priceCents: 4690,
      shortDescription:
        "A fine line of tiny pearls with one golden bead in the middle.",
      details: {
        process: {
          eyebrow: "Craft",
          title: "Made to last",
          mediaImage: null,
          stats: [{ value: "11 g", label: "Weight" }],
        },
      },
    });

    const charms = [];
    const charmNames = ["Joy Charm", "Dolce Vita Charm", "Luna Charm", "Iris Charm"];
    for (let i = 0; i < 4; i += 1) {
      const charm = await createTestProduct(runId, {
        name: charmNames[i]!,
        status: "ACTIVE",
        visibility: "PUBLIC",
        publishedAt: new Date(),
        imageUrl: "https://placehold.co/600x600/png",
        priceCents: 1590 + i * 100,
        slugSuffix: `charm-${i}`,
      });
      charms.push(charm);
      const variant = await createTestProductVariant(charm.id, {
        sku: `${charm.sku}-V`,
        status: "ACTIVE",
        stockOnHand: 2,
        priceCents: 1590 + i * 100,
      });
      await db.productVariant.update({
        where: { id: variant.id },
        data: { shopifyVariantId: `gid://shopify/ProductVariant/e2e-charm-${runId}-${i}` },
      });
      await db.productPairing.create({
        data: {
          baseProductId: base.id,
          addonProductId: charm.id,
          sortOrder: i,
        },
      });
    }

    const baseVariant = await createTestProductVariant(base.id, {
      sku: `${base.sku}-V`,
      status: "ACTIVE",
      stockOnHand: 5,
      priceCents: 4690,
    });
    await db.productVariant.update({
      where: { id: baseVariant.id },
      data: { shopifyVariantId: `gid://shopify/ProductVariant/e2e-base4-${runId}` },
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/en/products/${base.slug}`);
    await expect(page.locator('[data-component="AnnouncementMarquee"]')).toBeVisible();
    await expect(page.locator('[data-component="ProductPairingCarousel"]')).toHaveCount(1);
    await page.locator('[data-component="ProductPairingCarousel"] button').first().click();

    const kitPanel = page.locator('[data-component="ProductPurchasePanel"][data-pairing="kit"]');
    await expect(kitPanel).toBeVisible();
    const ctaButtons = kitPanel.locator('[data-kit-ctas="stacked"] button, [data-kit-ctas="stacked"] a');
    await expect(ctaButtons).toHaveCount(2);

    // Hero entrance animations (delay ~0.68s + duration ~0.7s). Measure at rest.
    // Prefer animation/geometry settle over fixed sleep (DEAD-007 inventory).
    // Announcement marquee uses infinite CSS animation — exclude it / Infinity iterations.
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

    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(async () => page.evaluate(() => window.scrollY)).toBe(0);

    // Bottoms must stabilize (avoids mid-layout frames after charm select).
    const settle = { previous: null as number[] | null };
    await expect
      .poll(
        async () => {
          await page.evaluate(() => window.scrollTo(0, 0));
          const next = await ctaButtons.evaluateAll((nodes) =>
            nodes.map((node) => Math.round(node.getBoundingClientRect().bottom)),
          );
          const prior = settle.previous;
          const stable =
            prior != null &&
            prior.length === next.length &&
            prior.every((value, index) => value === next[index]);
          settle.previous = next;
          return stable;
        },
        { timeout: 5_000 },
      )
      .toBe(true);

    const bottoms = settle.previous;
    expect(bottoms).not.toBeNull();
    expect(bottoms!).toHaveLength(2);
    for (const bottom of bottoms!) {
      expect(bottom).toBeLessThan(900);
    }
  });
});
