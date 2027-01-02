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

    await list.scrollIntoViewIfNeeded();
    const firstGrip = list.getByRole("button", { name: `Drag ${before[0]}` });
    const secondRow = list.locator("[data-row-id]").nth(1);
    const secondBox = await secondRow.boundingBox();
    expect(secondBox).not.toBeNull();
    if (!secondBox) throw new Error("Second row has no box.");
    await firstGrip.dragTo(secondRow, {
      targetPosition: { x: secondBox.width / 2, y: secondBox.height * 0.75 },
    });

    await page.getByRole("button", { name: "Save Shared" }).click();
    await expect(page.getByText("Shared saved.")).toBeVisible();

    await page.reload();
    await page.goto("/admin/shared#shared-header");
    const after = await titles();
    expect(after[0]).toBe(before[1]);
    expect(after[1]).toBe(before[0]);

    const restoredList = page.getByRole("list", { name: "Main links" });
    await restoredList.scrollIntoViewIfNeeded();
    const restoreGrip = restoredList.getByRole("button", {
      name: `Drag ${after[0]}`,
    });
    const restoreRow = restoredList.locator("[data-row-id]").nth(1);
    const restoreBox = await restoreRow.boundingBox();
    expect(restoreBox).not.toBeNull();
    if (!restoreBox) throw new Error("Second row has no box.");
    await restoreGrip.dragTo(restoreRow, {
      targetPosition: { x: restoreBox.width / 2, y: restoreBox.height * 0.75 },
    });
    await page.getByRole("button", { name: "Save Shared" }).click();
    await expect(page.getByText("Shared saved.")).toBeVisible();
    await page.reload();
    await page.goto("/admin/shared#shared-header");
    expect(await titles()).toEqual(before);
  });
});
