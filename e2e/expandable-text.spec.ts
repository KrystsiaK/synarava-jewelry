import type { Page } from "@playwright/test";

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

type SamplerBag = {
  phase: "idle" | "running" | "done";
  samples: FrameSample[];
};

declare global {
  interface Window {
    __expandableTextE2e?: SamplerBag;
  }
}

async function installClickFrameSampler(page: Page, rootSelector: string) {
  await page.evaluate((selector) => {
    const root = document.querySelector(selector);
    if (!root || (root as HTMLElement).dataset.e2eSampler === "true") return;

    const button = root.querySelector('[data-expandable-text-toggle="true"]');
    const clip = root.querySelector('[data-expandable-text-clip="true"]');
    if (!button || !clip) {
      throw new Error("ExpandableText sampler: toggle or clip missing");
    }

    (root as HTMLElement).dataset.e2eSampler = "true";
    window.__expandableTextE2e = { phase: "idle", samples: [] };

    button.addEventListener(
      "click",
      () => {
        const bag = window.__expandableTextE2e;
        if (!bag) return;
        bag.samples = [];
        bag.phase = "running";

        const deadline = performance.now() + 550;
        const tick = () => {
          const clipEl = root.querySelector(
            '[data-expandable-text-clip="true"]',
          ) as HTMLElement | null;
          const buttonEl = root.querySelector(
            '[data-expandable-text-toggle="true"]',
          ) as HTMLElement | null;
          if (clipEl && buttonEl) {
            const clipRect = clipEl.getBoundingClientRect();
            const buttonRect = buttonEl.getBoundingClientRect();
            bag.samples.push({
              clipHeight: clipRect.height,
              gap: clipRect.bottom - buttonRect.top,
              inlineHeight: clipEl.style.height,
            });
          }
          if (performance.now() < deadline) {
            requestAnimationFrame(tick);
          } else {
            bag.phase = "done";
          }
        };
        requestAnimationFrame(tick);
      },
      { capture: true },
    );
  }, rootSelector);
}

async function waitForSamplerDone(page: Page) {
  await expect
    .poll(() => page.evaluate(() => window.__expandableTextE2e?.phase ?? "idle"), {
      timeout: 8_000,
    })
    .toBe("done");
}

async function readSamples(page: Page): Promise<FrameSample[]> {
  return page.evaluate(() => window.__expandableTextE2e?.samples ?? []);
}

function expectHeightAnimation(samples: FrameSample[], direction: "expand" | "collapse") {
  try {
    assertHeightAnimation(samples, direction);
  } catch (error) {
    expect.fail(error instanceof Error ? error.message : String(error));
  }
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
      { timeout: 2_000 },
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

async function openHeroExpandable(page: Page, slug: string) {
  await page.goto(`/en/products/${slug}`, { waitUntil: "domcontentloaded" });
  const hero = page.locator(HERO_EXPANDABLE).first();
  await expect(hero).toBeVisible();
  await installClickFrameSampler(page, HERO_EXPANDABLE);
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

    await toggle.click();
    await waitForSamplerDone(page);
    expectHeightAnimation(await readSamples(page), "expand");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await assertClipHeightAuto(page, HERO_EXPANDABLE);

    await toggle.click();
    await waitForSamplerDone(page);
    expectHeightAnimation(await readSamples(page), "collapse");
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