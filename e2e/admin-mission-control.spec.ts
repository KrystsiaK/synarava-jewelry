import { hasAdminCredentials } from "./support/auth";
import { expect, test } from "./support/fixtures";

test.describe("Admin Mission Control", () => {
  test.beforeEach(() => {
    test.skip(!hasAdminCredentials(), "Local admin credentials are not configured.");
  });

  test("opens Status, switches to Map, selects a row, and avoids horizontal scroll", async ({
    page,
  }) => {
    await page.goto("/admin/mission-control");
    await expect(page.getByRole("heading", { name: "Mission Control" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Status" })).toBeVisible();

    const firstRow = page.locator("[data-testid^='mc-status-row-']").first();
    if (await firstRow.count()) {
      await firstRow.click();
      await expect(page.getByTestId("mc-node-panel")).toBeVisible();
    }

    await page.getByRole("tab", { name: "Map" }).click();
    await expect(page.getByRole("button", { name: "Fit view", exact: true })).toBeVisible();

    for (const width of [390, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      );
      expect(overflow, `horizontal scroll at ${width}`).toBe(false);
    }
  });
});
