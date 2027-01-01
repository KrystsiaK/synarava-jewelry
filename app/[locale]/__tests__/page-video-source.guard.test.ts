import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

function source(relativePath: string) {
  return readFileSync(join(process.cwd(), relativePath), "utf8");
}

describe("storefront video sources", () => {
  it("reads the home hero video from page content", () => {
    const home = source("app/[locale]/page.tsx");
    expect(home).toContain("content.heroVideo");
    expect(home).toContain("heroImage: content.heroImage");
    expect(home).not.toContain("homeBeads");
    expect(home).not.toContain("getSiteVideos");
  });

  it("reads about hero and movement videos from page content", () => {
    const about = source("app/[locale]/about/page.tsx");
    expect(about).toContain("content.heroVideo");
    expect(about).toContain("content.movementVideo");
    expect(about).not.toContain("braceletFilm");
    expect(about).not.toContain("materialsFilm");
  });

  it("reads the product fit film from the site setting", () => {
    const product = source("app/[locale]/artifacts/[id]/product-page.tsx");
    expect(product).toContain("braceletFilm");
    expect(product).toContain("getSiteVideos");
  });

  it("hides the movement section without a video", () => {
    const aboutPage = source("components/about/about-page.tsx");
    expect(aboutPage).toContain("if (!title || !videoSrc) return null");
  });
});
