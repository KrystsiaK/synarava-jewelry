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
    await expect(page.getByRole("button", { name: "Status", exact: true })).toBeVisible();

    const firstRow = page.locator("[data-testid^='mc-status-row-']").first();
    if (await firstRow.count()) {
      await firstRow.click();
      await expect(page.getByTestId("mc-node-panel")).toBeVisible();
    }

    await page.getByRole("button", { name: "Map", exact: true }).click();
    await expect(page.getByRole("button", { name: "Fit view", exact: true })).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("button", { name: "Fit view", exact: true }).click();
    const namePx = await page.evaluate(() => {
      const name = document.querySelector(".mc-node h3, .mc-node__reference-name");
      const viewport = document.querySelector(".react-flow__viewport");
      if (!name || !viewport) return 0;
      const font = Number.parseFloat(getComputedStyle(name).fontSize);
      const zoom = new DOMMatrix(getComputedStyle(viewport).transform).a;
      return font * zoom;
    });
    expect(namePx, "node name size at 1440x900").toBeGreaterThanOrEqual(12);
    const clipped = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".mc-node h3, .mc-node__reference-name")]
      .filter((name) => name.scrollHeight > name.clientHeight + 1 || name.scrollWidth > name.clientWidth + 1)
      .map((name) => name.textContent));
    expect(clipped, "clipped node names").toEqual([]);
    await page.getByTestId("mc-node-site-health").click();
    await expect(page.getByTestId("mc-node-panel")).toBeVisible();
    await expect(page.getByTestId("mc-node-site-health")).toBeInViewport();
    const panelWidth = await page.getByTestId("mc-node-panel").evaluate((panel) => panel.getBoundingClientRect().width);
    expect(panelWidth, "map panel width").toBeGreaterThanOrEqual(330);
    expect(panelWidth, "map panel width").toBeLessThanOrEqual(350);
    await expect(page.getByRole("button", { name: "Close service details" })).toBeVisible();

    for (const width of [390, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      );
      expect(overflow, `horizontal scroll at ${width}`).toBe(false);
    }
  });
});
