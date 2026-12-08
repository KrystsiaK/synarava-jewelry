import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Structural guard: layout-owned free-shipping marquee stays above overlapping
 * home sections (ArchivePathway uses relative z-20 + negative margin) for
 * hit-testing, and below sticky nav (50). Home no longer self-mounts.
 */
describe("announcement marquee stacking guard", () => {
  const pageSource = readFileSync(
    join(process.cwd(), "components/home/home-page.tsx"),
    "utf8",
  );
  const cssSource = readFileSync(join(process.cwd(), "app/globals.css"), "utf8");
  const placementSource = readFileSync(
    join(process.cwd(), "lib/content/announcement-marquee-placement.ts"),
    "utf8",
  );
  const localeLayoutSource = readFileSync(
    join(process.cwd(), "app/[locale]/layout.tsx"),
    "utf8",
  );

  it("keeps marquee z-index above ArchivePathway overlap and below header", () => {
    expect(pageSource).toMatch(
      /data-component="ArchivePathway"[\s\S]*?className="relative z-20 -mt-\[18svh]/,
    );

    const zVar = cssSource.match(/--z-announcement-marquee:\s*(\d+)/);
    expect(zVar?.[1]).toBeTruthy();
    const marqueeZ = Number(zVar![1]);
    expect(marqueeZ).toBeGreaterThan(20);
    expect(marqueeZ).toBeLessThan(50);

    expect(cssSource).toMatch(
      /\.announcement-marquee\s*\{[^}]*z-index:\s*var\(--z-announcement-marquee\)/s,
    );
  });

  it("uses viewport-budget hero height without announcement subtraction", () => {
    expect(pageSource).toContain(
      "h-[calc(100svh-var(--artifact-nav-height))]",
    );
    expect(pageSource).not.toContain("--announcement-marquee-height");
    // Shared --first-screen-height: nav-only by default; marquee subtracts via :has.
    expect(cssSource).toContain("--first-screen-height: calc(100svh - var(--artifact-nav-height))");
    expect(cssSource).toContain("#main-content:has(> .announcement-marquee)");
    expect(cssSource).toMatch(
      /#main-content:has\(>\s*\.announcement-marquee\)\s*\{[^}]*--first-screen-height:/s,
    );
    expect(cssSource).toMatch(
      /#main-content:has\(>\s*\.announcement-marquee\)\s*\.home-hero\s*\{[^}]*height:\s*var\(--first-screen-height\)/s,
    );
    expect(pageSource).not.toMatch(/min-h-\[108svh\]/);
    expect(pageSource).not.toMatch(/md:min-h-\[112vh\]/);
  });

  it("keeps a single layout exception list; home does not self-mount", () => {
    expect(placementSource).toContain("STOREFRONT_ANNOUNCEMENT_LAYOUT_PATHS");
    expect(placementSource).not.toContain('return "home"');
    expect(placementSource).toContain("isAdminRequestPath");
    expect(localeLayoutSource).toContain("shouldMountLayoutAnnouncementMarquee");
    expect(localeLayoutSource).toContain("resolveStorefrontAnnouncementMessage");
    expect(localeLayoutSource).toContain("<AnnouncementMarquee");
    expect(pageSource).not.toContain("<AnnouncementMarquee");
  });
});
