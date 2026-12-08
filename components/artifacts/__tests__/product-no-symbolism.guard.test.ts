import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Product pages must not render symbolism. Collection pages keep their own
 * symbolism section. Guard both sides so the feature cannot drift back onto PDP.
 */

const root = process.cwd();

describe("product symbolism removal", () => {
  it("product detail source does not define or mount SymbolismScrollSection", () => {
    const source = readFileSync(join(root, "components/artifacts/product-detail.tsx"), "utf8");
    expect(source).not.toMatch(/SymbolismScrollSection/);
    expect(source).not.toMatch(/SymbolismSection/);
    expect(source).not.toMatch(/symbolismLabel|symbolismTitle|symbolismBody|hideSymbolism/);
  });

  it("collection detail source still renders filled symbolism copy", () => {
    const source = readFileSync(join(root, "components/collections/collection-detail.tsx"), "utf8");
    expect(source).toMatch(/collection\.symbolismLabel/);
    expect(source).toMatch(/collection\.symbolismTitle/);
    expect(source).toMatch(/collection\.symbolismBody/);
    expect(source).toMatch(/collection\.symbolismBody2/);
  });
});
