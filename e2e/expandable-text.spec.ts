import type { Locator, Page } from "@playwright/test";

import {
  assertHeightAnimation,
  type FrameSample,
} from "./expandable-text-animation-expectations";
import { createTestProduct } from "./support/factories";
import { expect, test } from "./support/fixtures";

const SUMMARY =
  "Caprice necklace layers luminous crystal pearls with refined gold-tone details for a polished everyday silhouette…";
const DESCRIPTION = `${SUMMARY.slice(0, -1)} while remaining light and balanced enough for long days and evening light.`;

const HERO_EXPANDABLE =
  '[data-component="ProductHero"] [data-component="ExpandableText"]';

const SAMPLE_DURATION_MS = 600;

async function sampleClipHeights(
  page: Page,
  rootSelector: string,
  durationMs = SAMPLE_DURATION_MS,
): Promise<FrameSample[]> {
  return page.evaluate(
    async ({ selector, durationMs }) => {
      const clipSelector = `${selector} [data-expandable-text-clip="true"]`;
      const btnSelector = `${selector} [data-expandable-text-toggle="true"]`;
      const samples: FrameSample[] = [];
      const end = performance.now() + durationMs;
      while (performance.now() < end) {
        const clipEl = document.querySelector(clipSelector) as HTMLElement | null;
        const buttonEl = document.querySelector(btnSelector) as HTMLElement | null;
        if (clipEl && buttonEl) {
          const clipRect = clipEl.getBoundingClientRect();
          const buttonRect = buttonEl.getBoundingClientRect();
          samples.push({
            clipHeight: clipRect.height,
            gap: clipRect.bottom - buttonRect.top,
            inlineHeight: clipEl.style.height,
          });
        }
        await new Promise<void>((resolve) => setTimeout(resolve, 16));
      }
      return samples;
    },
    { selector: rootSelector, durationMs },
  );
}

async function assertClipHeightAuto(page: Page, rootSelector: string) {
  await expect
    .poll(
      async () =>
        page.evaluate((selector) => {
          const clip = document.querySelector(
            `${selector} [data-expandable-text-clip="true"]`,
          ) as HTMLElement | null;
          return clip?.style.height === "auto";
        }, rootSelector),
      { timeout: 4_000 },
    )
    .toBe(true);
}

async function lineChevronGapPx(button: import("@playwright/test").Locator) {
  return button.evaluate((node) => {
    const line = node.querySelector('[data-expandable-text-line="true"]');
    const chevron = node.querySelector('[data-expandable-text-chevron="true"]');
    if (!line || !chevron) return null;
    const lineRect = line.getBoundingClientRect();
    const chevronRect = chevron.getBoundingClientRect();
    return chevronRect.left - lineRect.right;
  });
}

async function seedExpandableProduct(runId: string) {
  return createTestProduct(runId, {
    name: `E2E Expandable Text ${runId}`,
    status: "ACTIVE",
    visibility: "PUBLIC",
    publishedAt: new Date(),
    shortDescription: SUMMARY,
    description: DESCRIPTION,
  });
}

/** Hero actions row can overlap the toggle on narrow viewports; fire click in-page. */
async function dispatchToggleClick(toggle: Locator) {
  await toggle.scrollIntoViewIfNeeded();
  await toggle.evaluate((button) => {
    button.click();
  });
}

async function openHeroExpandable(page: Page, slug: string) {
  await page.goto(`/en/products/${slug}`, { waitUntil: "domcontentloaded" });
  const hero = page.locator(HERO_EXPANDABLE).first();
  await expect(hero).toBeVisible();
  return hero;
}

test.describe("ExpandableText", () => {
  test("animates clip height smoothly on expand and collapse", async ({
    page,
    runId,
  }) => {
    const product = await seedExpandableProduct(runId);
    const hero = await openHeroExpandable(page, product.slug);
    const toggle = hero.locator('[data-expandable-text-toggle="true"]');
    await expect(toggle).toHaveAttribute("aria-expanded", "false");

    const expandSamplesPromise = sampleClipHeights(page, HERO_EXPANDABLE);
    await dispatchToggleClick(toggle);
    const expandSamples = await expandSamplesPromise;
    assertHeightAnimation(expandSamples, "expand");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await assertClipHeightAuto(page, HERO_EXPANDABLE);

    const collapseSamplesPromise = sampleClipHeights(page, HERO_EXPANDABLE);
    await dispatchToggleClick(toggle);
    const collapseSamples = await collapseSamplesPromise;
    assertHeightAnimation(collapseSamples, "collapse");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await assertClipHeightAuto(page, HERO_EXPANDABLE);
  });

  test("keeps the decorative line from overlapping the chevron on hover (desktop)", async ({
    page,
    runId,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "chromium",
      "Hover gap assertion is desktop Chromium only",
    );

    await page.setViewportSize({ width: 1280, height: 900 });
    const product = await seedExpandableProduct(runId);
    const hero = await openHeroExpandable(page, product.slug);
    const toggle = hero.locator('[data-expandable-text-toggle="true"]');

    const idleGap = await lineChevronGapPx(toggle);
    expect(idleGap).not.toBeNull();
    expect(idleGap!).toBeGreaterThanOrEqual(-1);

    await toggle.hover();
    await expect
      .poll(async () => await lineChevronGapPx(toggle), { timeout: 2_000 })
      .toBeGreaterThanOrEqual(-1);
  });
});