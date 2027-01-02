import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("app/globals.css", "utf8");

/** Home is one landing page: one background in each theme, no section paints its own. */
describe("Home background", () => {
  it("comes from the page background token", () => {
    expect(css).toMatch(/\.home-experience \{[^}]*background: var\(--color-background\);/);
    expect(css).not.toMatch(/data-theme="dark"\] \.home-experience \{[^}]*background:/);
  });

  it("is not repainted by The Edit or the reviews", () => {
    expect(css).not.toContain(".edit-showcase-section");
    const reviews = readFileSync("components/reviews/worn-by-you.tsx", "utf8");
    expect(reviews.match(/data-component="WornByYou"[\s\S]*?className="([^"]*)"/)?.[1]).not.toMatch(/\bbg-/);
  });
});
