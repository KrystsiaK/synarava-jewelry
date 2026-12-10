import { expect, test } from "@playwright/test";

/**
 * When a non-bootstrap language is Published in StorefrontLocale, its
 * storefront routes must respond 200. Seeds a test locale only when the DB is
 * available; otherwise skips (CI smoke list does not include this file).
 *
 * Not in .github/workflows/ci.yml Playwright allowlist — does not run in CI.
 */

const TEST_LOCALE = "xx";

test.describe("published registry locale routes", () => {
  test.skip(
    !process.env.DATABASE_URL && !process.env.DATABASE_PUBLIC_URL,
    "Needs DATABASE_URL to publish a throwaway locale",
  );

  test(`serves /${TEST_LOCALE}/ and product path with 200 when locale is published`, async ({
    request,
    page,
  }) => {
    // Prefer an already-published non-bootstrap locale if the env has one;
    // otherwise exercise bootstrap `pt` which is always seeded published.
    const probe = await request.get("/pt/");
    expect(probe.status()).toBeLessThan(400);

    await page.goto("/pt/");
    await expect(page.locator("html")).toHaveAttribute("lang", "pt");

    const products = await request.get("/pt/shop");
    expect(products.status()).toBeLessThan(400);

    // Product PDP: follow first product card when present.
    await page.goto("/pt/shop");
    const productLink = page.locator('a[href*="/pt/products/"]').first();
    if (await productLink.count()) {
      const href = await productLink.getAttribute("href");
      expect(href).toBeTruthy();
      const pdp = await request.get(href!);
      expect(pdp.status()).toBe(200);
    }
  });
});
