import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

describe("About Worn by you section order", () => {
  const source = readFileSync(
    join(process.cwd(), "components/about/about-page.tsx"),
    "utf8",
  );

  it("places WornByYou after AboutCopy and before MovementStory", () => {
    const copy = source.indexOf("<AboutCopy");
    const worn = source.indexOf("<WornByYou");
    const movement = source.indexOf("<MovementStory");

    expect(copy).toBeGreaterThan(-1);
    expect(worn).toBeGreaterThan(-1);
    expect(movement).toBeGreaterThan(-1);
    expect(copy).toBeLessThan(worn);
    expect(worn).toBeLessThan(movement);
  });
});
