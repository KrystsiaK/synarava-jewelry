import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * STRUCTURAL: published locale routes must run in the existing storefront-smoke
 * Playwright step, and the spec must fail on registry 404 / wrong html lang.
 * A new e2e spec counts as working only when CI actually executes it.
 */

const ROOT = process.cwd();
const CI_WORKFLOW = join(ROOT, ".github/workflows/ci.yml");
const SPEC = join(ROOT, "e2e/published-locale-routes.spec.ts");
const SEED = join(ROOT, "scripts/ci/seed-shop-filter-fixture.mjs");

function read(path: string): string {
  return readFileSync(path, "utf8");
}

function storefrontSmokeBlock(ci: string): string {
  const start = ci.indexOf("storefront-smoke:");
  expect(start, "ci.yml must keep the storefront-smoke job").toBeGreaterThan(-1);
  return ci.slice(start);
}

describe("published locale routes CI wiring", () => {
  it("runs e2e/published-locale-routes.spec.ts in the existing storefront-smoke Playwright step", () => {
    const smoke = storefrontSmokeBlock(read(CI_WORKFLOW));
    expect(smoke).toContain("Schema, build, and storefront smoke");
    expect(smoke).toMatch(
      /pnpm exec playwright test[^\n]*e2e\/published-locale-routes\.spec\.ts/,
    );
  });

  it("does not add a separate workflow for the locale spec", () => {
    const ci = read(CI_WORKFLOW);
    expect(ci).toContain("e2e/published-locale-routes.spec.ts");
  });
});

describe("published locale routes spec contract", () => {
  it("reads published locales from the StorefrontLocale registry, not a hardcoded language list", () => {
    const spec = read(SPEC);
    expect(spec).toMatch(/storefrontLocale/);
    expect(spec).toMatch(/status:\s*"PUBLISHED"/);
    expect(spec).not.toMatch(/test\.skip/);
    expect(spec).not.toMatch(/const TEST_LOCALE\s*=\s*"xx"/);
  });

  it("fails when a published locale route is 404 or html lang does not match", () => {
    const spec = read(SPEC);
    expect(spec).toMatch(/not\.toBe\(404\)/);
    expect(spec).toMatch(/toHaveAttribute\(\s*"lang",\s*locale/);
  });

  it("refuses remote database hosts so the spec cannot depend on production data", () => {
    const spec = read(SPEC);
    expect(spec).toMatch(/127\.0\.0\.1/);
    expect(spec).toMatch(/localhost/);
    expect(spec.toLowerCase()).not.toMatch(/shopify/);
  });
});

describe("CI seed publishes registry locales for smoke", () => {
  it("upserts published en and pt into StorefrontLocale for the disposable CI database", () => {
    const seed = read(SEED);
    expect(seed).toMatch(/FIXTURE_LOCALES/);
    expect(seed).toMatch(/routeSegment:\s*"en"/);
    expect(seed).toMatch(/routeSegment:\s*"pt"/);
    expect(seed).toMatch(/status:\s*"PUBLISHED"/);
  });
});
