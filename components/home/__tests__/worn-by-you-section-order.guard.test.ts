import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

describe("Home Worn by you section order", () => {
  const source = readFileSync(
    join(process.cwd(), "components/home/home-page.tsx"),
    "utf8",
  );

  it("places WornByYou between EditShowcase and MaterialLab", () => {
    const edit = source.indexOf("<EditShowcase");
    const worn = source.indexOf("<WornByYou");
    const material = source.indexOf("<MaterialLab");

    expect(edit).toBeGreaterThan(-1);
    expect(worn).toBeGreaterThan(-1);
    expect(material).toBeGreaterThan(-1);
    expect(edit).toBeLessThan(worn);
    expect(worn).toBeLessThan(material);
  });
});
