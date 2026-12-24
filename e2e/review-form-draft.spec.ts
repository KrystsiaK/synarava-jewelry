import { expect, test } from "@playwright/test";
import path from "node:path";

/**
 * Review form draft UX (photo SSoT, consent, thanks, draft card).
 *
 * CI honesty: storefront-smoke in `.github/workflows/ci.yml` only runs an
 * explicit allowlist (smoke, shop-catalog-filter-cache, product-pairings,
 * product-hero-first-screen, expandable-text, mobile-pdp-conversion).
 * This spec is NOT on that list, so it does not count as CI-covered until
 * added there with a stable product + photo-upload fixture.
 */

const FIXTURE_JPEG = path.join(process.cwd(), "public/og-default.jpg");

test.describe("review form draft UX", () => {
  test("photo counter, consent, and minLength match the new contract @375", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/en/shop");
    const productLink = page.locator('a[href*="/products/"]').first();
    test.skip((await productLink.count()) === 0, "No products in this environment");
    await productLink.click();
    await page.locator("#reviews").scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: "Write a review" }).click();

    const body = page.locator('textarea[name="body"]');
    await expect(body).toHaveAttribute("minlength", "3");
    await expect(page.getByRole("checkbox")).toHaveCount(0);

    const picker = page.getByTestId("review-photo-picker");
    await picker.setInputFiles([FIXTURE_JPEG, FIXTURE_JPEG]);
    await expect(page.getByTestId("review-photo-count")).toHaveText("2/3");
    await expect(page.getByTestId("review-photo-previews").locator("img")).toHaveCount(2);
    await expect(page.getByRole("checkbox")).toBeVisible();
    await expect(page.getByRole("checkbox")).toHaveAttribute("required", "");
  });

  test("photo counter stays in sync at 1280 after remove", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/en/shop");
    const productLink = page.locator('a[href*="/products/"]').first();
    test.skip((await productLink.count()) === 0, "No products in this environment");
    await productLink.click();
    await page.locator("#reviews").scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: "Write a review" }).click();

    const picker = page.getByTestId("review-photo-picker");
    await picker.setInputFiles([FIXTURE_JPEG, FIXTURE_JPEG]);
    await expect(page.getByTestId("review-photo-count")).toHaveText("2/3");
    await page.getByRole("button", { name: /Remove photo 1/i }).click();
    await expect(page.getByTestId("review-photo-count")).toHaveText("1/3");
    await expect(page.getByTestId("review-photo-previews").locator("img")).toHaveCount(1);
  });
});
