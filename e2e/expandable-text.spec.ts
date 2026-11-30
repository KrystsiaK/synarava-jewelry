import type { Locator, Page } from "@playwright/test";
import { createTestProduct } from "./support/factories";
import { expect, test } from "./support/fixtures";

const SUMMARY =
  "Caprice necklace layers luminous crystal pearls with refined gold-tone details for a polished everyday silhouette…";
const DESCRIPTION = `${SUMMARY.slice(0, -1)} while remaining light and balanced enough for long days and evening light.`;
const ROOT = '[data-component="ProductHero"] [data-component="ExpandableText"]';

type Frame = { ms: number; h: number; gap: number; inline: string };

declare global {
  interface Window {
    __expandableHeightSamples?: Promise<Frame[]>;
  }
}

async function openToggle(page: Page, runId: string) {
  const product = await createTestProduct(runId, {
    name: `E2E Expandable Text ${runId}`,
    status: "ACTIVE",
    visibility: "PUBLIC",
    publishedAt: new Date(),
    shortDescription: SUMMARY,
    description: DESCRIPTION,
  });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(`/en/products/${product.slug}`, { waitUntil: "domcontentloaded" });
  const toggle = page.locator(ROOT).locator('[data-expandable-text-toggle="true"]');
  await expect(toggle).toBeVisible();
  return toggle;
}

async function installClickHeightSampler(page: Page) {
  await page.evaluate((selector) => {
    const root = document.querySelector(selector);
    const btn = root?.querySelector(
      '[data-expandable-text-toggle="true"]',
    ) as HTMLButtonElement | null;
    if (!root || !btn || (root as HTMLElement).dataset.heightSampler === "true") return;
    (root as HTMLElement).dataset.heightSampler = "true";
    btn.addEventListener(
      "click",
      () => {
        window.__expandableHeightSamples = new Promise((resolve) => {
          const t0 = performance.now();
          const out: Frame[] = [];
          const tick = () => {
            const clip = root.querySelector(
              '[data-expandable-text-clip="true"]',
            ) as HTMLElement | null;
            const toggle = root.querySelector(
              '[data-expandable-text-toggle="true"]',
            ) as HTMLElement | null;
            if (clip && toggle) {
              const cr = clip.getBoundingClientRect();
              const br = toggle.getBoundingClientRect();
              out.push({
                ms: performance.now() - t0,
                h: cr.height,
                gap: br.top - cr.bottom,
                inline: clip.style.height,
              });
            }
            if (performance.now() - t0 < 600) requestAnimationFrame(tick);
            else resolve(out);
          };
          requestAnimationFrame(tick);
        });
      },
      { capture: true },
    );
  }, ROOT);
}

async function sampleWhileClicking(page: Page, toggle: Locator): Promise<Frame[]> {
  await installClickHeightSampler(page);
  await toggle.click();
  return page.evaluate(async () => {
    const bag = window.__expandableHeightSamples;
    if (!bag) throw new Error("height sampler missing");
    return bag;
  });
}

function assertMotion(frames: Frame[], up: boolean) {
  const hs = [
    ...frames.map((f) => f.h),
    ...frames
      .map((f) => f.inline)
      .filter((v) => v && v !== "auto")
      .map((v) => Number.parseFloat(v))
      .filter((n) => Number.isFinite(n)),
  ];
  const distinct = new Set(hs.map((h) => Math.round(h * 10) / 10)).size;
  if (distinct < 5) {
    console.log(
      "expandable-text height frames [ms, h]:",
      JSON.stringify(frames.map((f) => [Math.round(f.ms), f.h])),
    );
    throw new Error(`expected >= 5 distinct clip heights, got ${distinct}`);
  }
  expect(frames.length).toBeGreaterThanOrEqual(8);
  expect(Math.abs(hs.at(-1)! - hs[0]!)).toBeGreaterThan(8);
  for (let i = 1; i < hs.length; i++) {
    if (up && hs[i]! < hs[i - 1]! - 1) throw new Error(`non-monotonic expand at ${i}`);
    if (!up && hs[i]! > hs[i - 1]! + 1) throw new Error(`non-monotonic collapse at ${i}`);
  }
  for (const f of frames) {
    expect(f.gap).toBeGreaterThanOrEqual(-1);
    expect(f.gap).toBeLessThan(28);
  }
}

test.describe("ExpandableText", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "chromium only");
  });

  test("animates clip height on expand and collapse", async ({ page, runId }) => {
    for (const width of [1280, 390] as const) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      const toggle = await openToggle(page, runId);
      assertMotion(await sampleWhileClicking(page, toggle), true);
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      await expect
        .poll(
          () =>
            page.evaluate((sel) => {
              const clip = document.querySelector(
                `${sel} [data-expandable-text-clip="true"]`,
              ) as HTMLElement | null;
              return clip?.style.height === "auto";
            }, ROOT),
          { timeout: 2_000 },
        )
        .toBe(true);
      assertMotion(await sampleWhileClicking(page, toggle), false);
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
    }
  });

  test("keeps line and chevron separated on hover", async ({ page, runId }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const toggle = await openToggle(page, runId);
    const gap = () =>
      toggle.evaluate((node) => {
        const line = node.querySelector('[data-expandable-text-line="true"]');
        const chevron = node.querySelector('[data-expandable-text-chevron="true"]');
        return line && chevron
          ? chevron.getBoundingClientRect().left - line.getBoundingClientRect().right
          : null;
      });
    expect(await gap()).toBeGreaterThanOrEqual(-1);
    await toggle.hover();
    await expect.poll(gap, { timeout: 2_000 }).toBeGreaterThanOrEqual(-1);
  });
});