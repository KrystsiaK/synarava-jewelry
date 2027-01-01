import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync } from "node:fs";

import { hasAdminCredentials } from "./support/auth";
import { expect, test } from "./support/fixtures";

// Minimal ISO BMFF header so the file is named and typed as MP4. Playback is
// not asserted; the storefront only needs a stored video URL.
const MINIMAL_MP4 = Buffer.from([
  0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70,
  0x69, 0x73, 0x6f, 0x6d, 0x00, 0x00, 0x00, 0x00,
  0x69, 0x73, 0x6f, 0x6d, 0x6d, 0x70, 0x34, 0x31,
]);

function smallMp4Path() {
  const dir = mkdtempSync(join(tmpdir(), "synarava-e2e-video-"));
  const path = join(dir, "home-hero.mp4");
  writeFileSync(path, MINIMAL_MP4);
  return path;
}

test.describe("Home hero video in the page editor", () => {
  test.beforeEach(() => {
    test.skip(!hasAdminCredentials(), "Local admin credentials are not configured.");
  });

  test("puts a small video on Home, shows it on the home page, then removes it", async ({ page }) => {
    await page.goto("/admin/pages/home");
    await expect(page.getByRole("heading", { name: /Home/ }).first()).toBeVisible();

    const card = page.locator('[data-component="AdminMediaField"]').first();
    await expect(card).toBeVisible();
    await card.locator('input[type="file"]').first().setInputFiles(smallMp4Path());
    await page.getByRole("button", { name: "Save page" }).first().click();
    await page.getByRole("button", { name: "Save page" }).last().click();
    await expect(page.getByText("Page updated.")).toBeVisible();

    await page.goto("/");
    await expect(page.locator(".home-hero video")).toBeVisible();

    await page.goto("/admin/pages/home");
    await page.locator('[data-component="AdminMediaField"]').first().getByRole("button", { name: "Remove" }).click();
    await page.getByRole("button", { name: "Save page" }).first().click();
    await page.getByRole("button", { name: "Save page" }).last().click();
    await expect(page.getByText("Page updated.")).toBeVisible();

    await page.goto("/");
    await expect(page.locator(".home-hero video")).toHaveCount(0);
    await expect(page.locator(".home-hero img").first()).toBeVisible();
  });
});
