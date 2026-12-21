import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Structural guard: the decorative REF_ID rail sits at left-10. From 1280px
 * the heading of the final CTA starts near that x, so the rail may appear
 * only from 1440px, where measurement showed a gap.
 */
describe("home fixed rail clearance guard", () => {
  const source = readFileSync(
    join(process.cwd(), "components/home/home-page.tsx"),
    "utf8",
  );

  it("shows the left and right margin rails only from 1440px", () => {
    const left = source.match(
      /data-home-fixed-rail="left"[^>]*className="([^"]+)"/,
    );
    const right = source.match(
      /data-home-fixed-rail="right"[^>]*className="([^"]+)"/,
    );

    expect(left?.[1]).toBeTruthy();
    expect(right?.[1]).toBeTruthy();
    expect(left![1]).toContain("hidden");
    expect(right![1]).toContain("hidden");
    expect(left![1]).toContain("min-[1440px]:block");
    expect(right![1]).toContain("min-[1440px]:block");
    expect(left![1]).not.toContain("xl:block");
    expect(right![1]).not.toContain("xl:block");
  });
});
