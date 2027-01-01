import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

describe("About movement video", () => {
  it("stays hidden without a video source", () => {
    const source = readFileSync(join(process.cwd(), "components/about/about-page.tsx"), "utf8");
    expect(source).toMatch(/if \(!title \|\| !videoSrc\) return null/);
  });
});
