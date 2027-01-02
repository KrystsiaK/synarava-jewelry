import { hasAdminCredentials } from "./support/auth";
import { expect, test } from "./support/fixtures";

test.describe("Admin ordered list drag", () => {
  test.beforeEach(() => {
    test.skip(!hasAdminCredentials(), "Local admin credentials are not configured.");
  });

  test("drags a menu link, saves, reloads, and keeps the order", async ({ page }) => {
    await page.goto("/admin/shared#shared-header");
    const list = page.getByRole("list", { name: "Main links" });
    await expect(list).toBeVisible();

    const titles = async () =>
      list.locator(".adm-ordered-list__title").allTextContents();
    const before = await titles();
    expect(before.length).toBeGreaterThan(1);

    const firstGrip = list.getByRole("button", { name: `Drag ${before[0]}` });
    const secondRow = list.locator("[data-row-id]").nth(1);
    await firstGrip.dragTo(secondRow);

    await page.getByRole("button", { name: "Save Shared" }).click();
    await expect(page.getByText("Shared saved.")).toBeVisible();

    await page.reload();
    await page.goto("/admin/shared#shared-header");
    const after = await titles();
    expect(after[0]).toBe(before[1]);
    expect(after[1]).toBe(before[0]);

    const restoreGrip = page.getByRole("list", { name: "Main links" }).getByRole("button", {
      name: `Drag ${after[0]}`,
    });
    await restoreGrip.dragTo(page.getByRole("list", { name: "Main links" }).locator("[data-row-id]").nth(1));
    await page.getByRole("button", { name: "Save Shared" }).click();
    await expect(page.getByText("Shared saved.")).toBeVisible();
    await page.reload();
    await page.goto("/admin/shared#shared-header");
    expect(await titles()).toEqual(before);
  });
});
