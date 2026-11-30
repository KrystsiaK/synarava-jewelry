import type { Locator, Page, TestInfo } from "@playwright/test";

import { createTestProduct } from "./support/factories";
import { expect, test } from "./support/fixtures";

const SUMMARY =
  "Caprice necklace layers luminous crystal pearls with refined gold-tone details for a polished everyday silhouette…";
const DESCRIPTION = `${SUMMARY.slice(0, -1)} while remaining light and balanced enough for long days and evening light.`;

const HERO_EXPANDABLE =
  '[data-component="ProductHero"] [data-component="ExpandableText"]';

const SAMPLE_DURATION_MS = 600;

type FrameSample = {
  clipHeight: number;
  gap: number;
  inlineHeight: string;
};

type PointerGeometry = {
  viewport: { width: number; height: number };
  toggleRect: { top: number; left: number; width: number; height: number };
  actionsRect: { top: number; left: number; width: number; height: number } | null;
  center: { x: number; y: number };
  hitDescription: string;
  rectsOverlap: boolean;
  toggleReceivesPointer: boolean;
};

function animationHeightSeries(samples: FrameSample[]): number[] {
  const fromRect = samples.map((s) => s.clipHeight);
  const fromInline = samples
    .map((s) => s.inlineHeight)
    .filter((h): h is string => Boolean(h) && h !== "auto")
    .map((h) => Number.parseFloat(h))
    .filter((n) => Number.isFinite(n));
  return [...fromRect, ...fromInline];
}

function assertHeightAnimation(
  samples: FrameSample[],
  direction: "expand" | "collapse",
): void {
  if (samples.length < 5) {
    throw new Error(`expected >= 5 frames, got ${samples.length}`);
  }

  const heights = animationHeightSeries(samples);
  const roundedUnique = new Set(heights.map((h) => Math.round(h * 10) / 10));
  if (roundedUnique.size < 5) {
    throw new Error(
      `expected >= 5 distinct clip heights, got ${roundedUnique.size} (${[...roundedUnique].join(", ")})`,
    );
  }

  const rectHeights = samples.map((s) => s.clipHeight);
  const start = rectHeights[0]!;
  const end = rectHeights[rectHeights.length - 1]!;
  if (Math.abs(end - start) <= 8) {
    throw new Error(`height delta too small: ${start} → ${end}`);
  }

  const growing = end > start;
  for (let i = 1; i < rectHeights.length; i++) {
    const prev = rectHeights[i - 1]!;
    const curr = rectHeights[i]!;
    if (growing && curr < prev - 1) {
      throw new Error(`non-monotonic expand at frame ${i}: ${prev} → ${curr}`);
    }
    if (!growing && curr > prev + 1) {
      throw new Error(`non-monotonic collapse at frame ${i}: ${prev} → ${curr}`);
    }
  }

  if (direction === "expand" && end <= start) {
    throw new Error(`expand direction but end ${end} <= start ${start}`);
  }
  if (direction === "collapse" && end >= start) {
    throw new Error(`collapse direction but end ${end} >= start ${start}`);
  }

  const gaps = samples.map((s) => s.gap);
  const baseGap = gaps[0]!;
  for (const gap of gaps) {
    if (Math.abs(gap - baseGap) > 1) {
      throw new Error(`gap drift: ${baseGap} vs ${gap}`);
    }
  }
}

async function readClipFrame(page: Page, rootSelector: string): Promise<FrameSample | null> {
  return page.evaluate((selector) => {
    const clipEl = document.querySelector(
      `${selector} [data-expandable-text-clip="true"]`,
    ) as HTMLElement | null;
    const buttonEl = document.querySelector(
      `${selector} [data-expandable-text-toggle="true"]`,
    ) as HTMLElement | null;
    if (!clipEl || !buttonEl) return null;
    const clipRect = clipEl.getBoundingClientRect();
    const buttonRect = buttonEl.getBoundingClientRect();
    return {
      clipHeight: clipRect.height,
      gap: clipRect.bottom - buttonRect.top,
      inlineHeight: clipEl.style.height,
    };
  }, rootSelector);
}

/** Poll from the test runner so Playwright can interleave `toggle.click()` with sampling. */
async function sampleClipHeights(
  page: Page,
  rootSelector: string,
  durationMs = SAMPLE_DURATION_MS,
): Promise<FrameSample[]> {
  const samples: FrameSample[] = [];
  const end = Date.now() + durationMs;
  while (Date.now() < end) {
    const frame = await readClipFrame(page, rootSelector);
    if (frame) samples.push(frame);
    await new Promise<void>((resolve) => setTimeout(resolve, 16));
  }
  return samples;
}

async function measureHeroPointerGeometry(
  page: Page,
  expandableSelector: string,
): Promise<PointerGeometry> {
  return page.evaluate((selector) => {
    const hero = document
      .querySelector(selector)
      ?.closest('[data-component="ProductHero"]');
    const toggle = hero?.querySelector(
      '[data-expandable-text-toggle="true"]',
    ) as HTMLElement | null;
    const actions = hero?.querySelector(
      '[data-product-hero-actions="true"]',
    ) as HTMLElement | null;

    const rectToJson = (rect: DOMRect) => ({
      top: Math.round(rect.top * 10) / 10,
      left: Math.round(rect.left * 10) / 10,
      width: Math.round(rect.width * 10) / 10,
      height: Math.round(rect.height * 10) / 10,
    });

    if (!toggle) {
      return {
        viewport: { width: window.innerWidth, height: window.innerHeight },
        toggleRect: { top: 0, left: 0, width: 0, height: 0 },
        actionsRect: null,
        center: { x: 0, y: 0 },
        hitDescription: "toggle-missing",
        rectsOverlap: false,
        toggleReceivesPointer: false,
      };
    }

    const toggleRect = toggle.getBoundingClientRect();
    const x = toggleRect.left + toggleRect.width / 2;
    const y = Math.min(
      toggleRect.bottom - 4,
      Math.max(toggleRect.top + 4, toggleRect.top + toggleRect.height / 2),
    );
    const hit = document.elementFromPoint(x, y);
    const actionsRect = actions?.getBoundingClientRect() ?? null;
    let rectsOverlap = false;
    if (actionsRect) {
      const hOverlap =
        toggleRect.left < actionsRect.right && toggleRect.right > actionsRect.left;
      const vOverlap =
        toggleRect.top < actionsRect.bottom && toggleRect.bottom > actionsRect.top;
      rectsOverlap = hOverlap && vOverlap;
    }

  const describeHit = (node: Element | null) => {
      if (!node) return "null";
      const el = node as HTMLElement;
      return [
        el.tagName.toLowerCase(),
        el.getAttribute("data-component"),
        el.getAttribute("data-product-hero-actions"),
        el.getAttribute("data-expandable-text-toggle"),
      ]
        .filter(Boolean)
        .join(" · ");
    };

    return {
      viewport: { width: window.innerWidth, height: window.innerHeight },
      toggleRect: rectToJson(toggleRect),
      actionsRect: actionsRect ? rectToJson(actionsRect) : null,
      center: { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 },
      hitDescription: describeHit(hit),
      rectsOverlap,
      toggleReceivesPointer: hit === toggle || (hit != null && toggle.contains(hit)),
    };
  }, expandableSelector);
}

async function attachPointerGeometry(
  testInfo: TestInfo,
  label: string,
  geometry: PointerGeometry,
) {
  await testInfo.attach(`pointer-geometry-${label}`, {
    body: JSON.stringify(geometry, null, 2),
    contentType: "application/json",
  });
}

async function scrollToggleIntoSafeView(toggle: Locator) {
  await toggle.evaluate((el) => {
    el.scrollIntoView({ block: "center", inline: "nearest" });
    const navH =
      Number.parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue(
          "--artifact-nav-height",
        ),
      ) || 72;
    const rect = el.getBoundingClientRect();
    const minTop = navH + 12;
    if (rect.top < minTop) {
      window.scrollBy({ top: rect.top - minTop });
    }
  });
}

/** Match product-pairings: finite running animations in hero settled (excludes infinite marquee). */
async function waitForHeroEntranceSettled(page: Page) {
  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          const hero = document.querySelector('[data-component="ProductHero"]');
          if (!hero) return false;
          const running = hero
            .getAnimations({ subtree: true })
            .filter((animation) => {
              if (animation.playState !== "running") return false;
              const iterations = animation.effect?.getComputedTiming().iterations;
              if (iterations === Infinity) return false;
              return true;
            }).length;
          return running === 0;
        }),
      { timeout: 8_000 },
    )
    .toBe(true);
}

async function waitForClientHydration(page: Page) {
  await page.waitForLoadState("load");
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
}

async function clickToggleAtHitPoint(toggle: Locator) {
  await toggle.scrollIntoViewIfNeeded();
  await scrollToggleIntoSafeView(toggle);
  await toggle.focus();
  await toggle.click();
}

async function clickUntilAriaExpanded(
  toggle: Locator,
  ariaExpanded: "true" | "false",
) {
  await expect(async () => {
    if ((await toggle.getAttribute("aria-expanded")) !== ariaExpanded) {
      await clickToggleAtHitPoint(toggle);
    }
    await expect(toggle).toHaveAttribute("aria-expanded", ariaExpanded);
  }).toPass({ timeout: 15_000 });
}

async function waitUntilToggleReceivesPointer(toggle: Locator) {
  await expect
    .poll(async () => {
      await scrollToggleIntoSafeView(toggle);
      return toggle.evaluate((button) => {
        const rect = button.getBoundingClientRect();
        const x = rect.left + rect.width / 2;
        const y = Math.min(
          rect.bottom - 4,
          Math.max(rect.top + 4, rect.top + rect.height / 2),
        );
        if (y < 0 || y > window.innerHeight) return false;
        const hit = document.elementFromPoint(x, y);
        return hit === button || (hit != null && button.contains(hit));
      });
    })
    .toBe(true);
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

async function ensureHeightTransitionsEnabled(page: Page) {
  await page.emulateMedia({ reducedMotion: "no-preference" });
}

async function waitForReducedMotionPreference(page: Page) {
  await expect
    .poll(
      async () =>
        page.evaluate(
          () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        ),
      { timeout: 5_000 },
    )
    .toBe(true);
}

async function waitForExpandableClientReady(page: Page, rootSelector: string) {
  await expect
    .poll(
      async () =>
        page.evaluate((selector) => {
          const root = document.querySelector(selector);
          const expandable = root?.closest('[data-component="ExpandableText"]');
          return (
            expandable?.getAttribute("data-expandable-text-ready") === "true"
          );
        }, rootSelector),
      { timeout: 15_000 },
    )
    .toBe(true);
}

async function waitForExpandableClipMounted(page: Page, rootSelector: string) {
  await expect
    .poll(
      async () =>
        page.evaluate((selector) => {
          const root = document.querySelector(selector);
          const clip = root?.querySelector(
            '[data-expandable-text-clip="true"]',
          ) as HTMLElement | null;
          const toggle = root?.querySelector(
            '[data-expandable-text-toggle="true"]',
          ) as HTMLButtonElement | null;
          return Boolean(
            clip && toggle && clip.clientHeight > 0 && toggle.offsetParent != null,
          );
        }, rootSelector),
      { timeout: 8_000 },
    )
    .toBe(true);
}

async function openHeroExpandable(page: Page, slug: string) {
  await ensureHeightTransitionsEnabled(page);
  await page.goto(`/en/products/${slug}`, { waitUntil: "load" });
  await waitForClientHydration(page);
  await waitForReducedMotionPreference(page);
  const hero = page.locator('[data-component="ProductHero"]').first();
  await expect(hero).toBeVisible();
  await waitForExpandableClipMounted(page, HERO_EXPANDABLE);
  await waitForExpandableClientReady(page, HERO_EXPANDABLE);
  return hero;
}

function heroExpandableToggle(hero: Locator) {
  return hero.locator('[data-expandable-text-toggle="true"]');
}

/** WebKit serializes evaluate + click; click first, then sample the transition. */
async function clickThenSampleClipHeights(
  page: Page,
  toggle: Locator,
  rootSelector: string,
): Promise<FrameSample[]> {
  const baseline = await readClipFrame(page, rootSelector);
  await clickToggleAtHitPoint(toggle);
  const during = await sampleClipHeights(page, rootSelector);
  return [...(baseline ? [baseline] : []), ...during];
}

/** WebKit often skips intermediate layout frames; assert settled height delta instead. */
async function assertSettledHeightChange(
  page: Page,
  toggle: Locator,
  rootSelector: string,
  direction: "expand" | "collapse",
  ariaExpanded: "true" | "false",
) {
  const before = (await readClipFrame(page, rootSelector))?.clipHeight ?? 0;
  await clickUntilAriaExpanded(toggle, ariaExpanded);
  await expect
    .poll(async () => {
      const frame = await readClipFrame(page, rootSelector);
      const after = frame?.clipHeight ?? 0;
      const delta = after - before;
      return direction === "expand" ? delta > 8 : delta < -8;
    }, { timeout: 4_000 })
    .toBe(true);
  await assertClipHeightAuto(page, rootSelector);
}

test.describe("ExpandableText", () => {
  test("animates clip height smoothly on expand and collapse", async ({
    page,
    runId,
  }, testInfo) => {
    const product = await seedExpandableProduct(runId);
    await ensureHeightTransitionsEnabled(page);
    const hero = await openHeroExpandable(page, product.slug);
    const toggle = heroExpandableToggle(hero);
    await expect(toggle).toHaveAttribute("aria-expanded", "false");

    if (testInfo.project.name !== "mobile-webkit-smoke") {
      await waitForHeroEntranceSettled(page);
    }
    await waitUntilToggleReceivesPointer(toggle);
    const geometry = await measureHeroPointerGeometry(page, HERO_EXPANDABLE);
    await attachPointerGeometry(testInfo, "after-entrance-settled", geometry);
    expect(geometry.toggleReceivesPointer).toBe(true);

    const isMobileSmoke = testInfo.project.name === "mobile-webkit-smoke";

    if (isMobileSmoke) {
      await assertSettledHeightChange(
        page,
        toggle,
        HERO_EXPANDABLE,
        "expand",
        "true",
      );
      await waitUntilToggleReceivesPointer(toggle);
      await assertSettledHeightChange(
        page,
        toggle,
        HERO_EXPANDABLE,
        "collapse",
        "false",
      );
    } else {
      const expandSamples = await clickThenSampleClipHeights(
        page,
        toggle,
        HERO_EXPANDABLE,
      );
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      assertHeightAnimation(expandSamples, "expand");
      await assertClipHeightAuto(page, HERO_EXPANDABLE);

      await waitUntilToggleReceivesPointer(toggle);
      const collapseSamples = await clickThenSampleClipHeights(
        page,
        toggle,
        HERO_EXPANDABLE,
      );
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      assertHeightAnimation(collapseSamples, "collapse");
      await assertClipHeightAuto(page, HERO_EXPANDABLE);
    }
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