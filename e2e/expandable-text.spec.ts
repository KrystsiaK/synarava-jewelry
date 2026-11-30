import type { Page } from "@playwright/test";

import { createTestProduct } from "./support/factories";
import { expect, test } from "./support/fixtures";

const SUMMARY =
  "Caprice necklace layers luminous crystal pearls with refined gold-tone details for a polished everyday silhouette…";
const DESCRIPTION = `${SUMMARY.slice(0, -1)} while remaining light and balanced enough for long days and evening light.`;

const SAMPLE_MS = 450;

type LayoutSample = { violation: number };

async function sampleViolationsDuring(
  page: Page,
  durationMs: number,
  action: () => Promise<void>,
) {
  await action();
  return page.evaluate(
    async ({ durationMs: ms }) => {
      const samples: LayoutSample[] = [];
      const root = document.querySelector('[data-component="ExpandableText"]');
      if (!root) return { samples, missing: true as const };

      const deadline = performance.now() + ms;
      while (performance.now() < deadline) {
        const clip = root.querySelector('[data-expandable-text-clip="true"]');
        const button = root.querySelector('[data-expandable-text-toggle="true"]');
        if (clip && button) {
          const clipRect = clip.getBoundingClientRect();
          const buttonRect = button.getBoundingClientRect();
          samples.push({ violation: clipRect.bottom - buttonRect.top });
        }
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => resolve());
        });
      }

      return { samples, missing: false as const };
    },
    { durationMs },
  );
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
  const hero = page.locator('[data-component="ProductHero"] [data-component="ExpandableText"]').first();
  await expect(hero).toBeVisible();
  return hero;
}

function assertSamplesWithinTolerance(
  samples: { samples: LayoutSample[]; missing: boolean },
) {
  expect(samples.missing).toBe(false);
  for (const sample of samples.samples) {
    expect(sample.violation).toBeLessThanOrEqual(1);
  }
}

test.describe("ExpandableText", () => {
  test("keeps the toggle under the clipped text while expanding and collapsing", async ({
    page,
    runId,
  }) => {
    test.setTimeout(90_000);

    const product = await seedExpandableProduct(runId);
    const hero = await openHeroExpandable(page, product.slug);
    const toggle = hero.locator('[data-expandable-text-toggle="true"]');
    await expect(toggle).toHaveAttribute("aria-expanded", "false");

    const expandSamples = await sampleViolationsDuring(page, SAMPLE_MS, () =>
      toggle.click(),
    );
    assertSamplesWithinTolerance(expandSamples);
    await expect(toggle).toHaveAttribute("aria-expanded", "true");

    const collapseSamples = await sampleViolationsDuring(page, SAMPLE_MS, () =>
      toggle.click(),
    );
    assertSamplesWithinTolerance(collapseSamples);
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  test("keeps the decorative line from overlapping the chevron on hover (desktop)", async ({
    page,
    runId,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "chromium",
      "Hover gap assertion is desktop Chromium only",
    );
    test.setTimeout(60_000);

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