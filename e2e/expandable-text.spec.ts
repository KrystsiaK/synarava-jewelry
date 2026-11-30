import { createTestProduct } from "./support/factories";
import { expect, test } from "./support/fixtures";

const SUMMARY =
  "Caprice necklace layers luminous crystal pearls with refined gold-tone details for a polished everyday silhouette…";
const DESCRIPTION = `${SUMMARY.slice(0, -1)} while remaining light and balanced enough for long days and evening light.`;

type LayoutSample = { clipBottom: number; buttonTop: number; violation: number };

async function sampleClipButtonLayout(page: import("@playwright/test").Page, durationMs: number) {
  return page.evaluate(
    async ({ durationMs: ms }) => {
      const samples: LayoutSample[] = [];
      const root = document.querySelector('[data-component="ExpandableText"]');
      if (!root) return { samples, missing: true as const };

      const deadline = performance.now() + ms;
      const sample = () => {
        const clip = root.querySelector('[data-expandable-text-clip="true"]');
        const button = root.querySelector('[data-expandable-text-toggle="true"]');
        if (clip && button) {
          const clipRect = clip.getBoundingClientRect();
          const buttonRect = button.getBoundingClientRect();
          const violation = clipRect.bottom - buttonRect.top;
          samples.push({
            clipBottom: clipRect.bottom,
            buttonTop: buttonRect.top,
            violation,
          });
        }
        if (performance.now() < deadline) requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);

      await new Promise<void>((resolve) => {
        const wait = () => {
          if (performance.now() >= deadline) resolve();
          else requestAnimationFrame(wait);
        };
        requestAnimationFrame(wait);
      });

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
    imageUrl: "https://placehold.co/800x1000/png",
  });
}

async function openHeroExpandable(page: import("@playwright/test").Page, slug: string) {
  await page.goto(`/en/products/${slug}`);
  const hero = page.locator('[data-component="ProductHero"] [data-component="ExpandableText"]').first();
  await expect(hero).toBeVisible();
  return hero;
}

test.describe("ExpandableText", () => {
  test("keeps the toggle under the clipped text while expanding and collapsing", async ({
    page,
    runId,
  }) => {
    const product = await seedExpandableProduct(runId);
    const hero = await openHeroExpandable(page, product.slug);
    const toggle = hero.locator('[data-expandable-text-toggle="true"]');
    await expect(toggle).toHaveAttribute("aria-expanded", "false");

    const sampling = sampleClipButtonLayout(page, 500);
    await toggle.click();
    const expandSamples = await sampling;
    expect(expandSamples.missing).toBe(false);
    for (const sample of expandSamples.samples) {
      expect(sample.violation).toBeLessThanOrEqual(1);
    }

    await expect(toggle).toHaveAttribute("aria-expanded", "true");

    const collapseSampling = sampleClipButtonLayout(page, 500);
    await toggle.click();
    const collapseSamples = await collapseSampling;
    for (const sample of collapseSamples.samples) {
      expect(sample.violation).toBeLessThanOrEqual(1);
    }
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
    await page.setViewportSize({ width: 1280, height: 900 });
    const product = await seedExpandableProduct(runId);
    const hero = await openHeroExpandable(page, product.slug);
    const toggle = hero.locator('[data-expandable-text-toggle="true"]');

    const idleGap = await lineChevronGapPx(toggle);
    expect(idleGap).not.toBeNull();
    expect(idleGap!).toBeGreaterThanOrEqual(-1);

    await toggle.hover();
    await page.waitForTimeout(350);

    const hoverGap = await lineChevronGapPx(toggle);
    expect(hoverGap).not.toBeNull();
    expect(hoverGap!).toBeGreaterThanOrEqual(-1);
  });
});