import { hasAdminCredentials } from "./support/auth";
import { createTestPage, testDataPrefix } from "./support/factories";
import { expect, test } from "./support/fixtures";

// Runs in the "chromium-admin" project (see playwright.config.ts), which
// starts every test already authenticated via the storage state produced by
// support/auth.setup.ts.
test.describe("Admin pages CRUD", () => {
  test.beforeEach(() => {
    test.skip(!hasAdminCredentials(), "Local admin credentials are not configured.");
  });

  test("creates a page from the create form and lands on its edit route", async ({ page, runId }) => {
    const slug = `${testDataPrefix(runId)}-page-create`;
    const title = `E2E Create Page ${runId}`;

    await page.goto("/admin/pages/new");
    await page.locator('input[name="title"]').fill(title);
    await page.locator('input[name="slug"]').fill(slug);
    // The draft-autosave (700ms debounce, see use-draft-autosave.ts) can still
    // have a flush in flight or queued right after the fields above are
    // filled. Submitting while one is pending races it: the create below can
    // land correctly and then get silently overwritten by a stale queued
    // autosave reading the just-reset (blank) form. Let the debounce fire and
    // its request(s) fully settle before submitting.
    await page.waitForTimeout(750);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Create page" }).click();

    await page.waitForURL(`**/admin/pages/${slug}`);
    await expect(page.getByRole("heading", { name: title }).first()).toBeVisible();
  });

  test("publishes, drafts, archives, and deletes a page from the pages table", async ({ page, runId }) => {
    const testPage = await createTestPage(runId, { status: "DRAFT" });

    await page.goto("/admin/pages");
    const row = page.locator(".adm-catalog-card").filter({ hasText: testPage.slug });
    const status = row.locator('[data-role="workflow-status"]');

    await row.getByRole("button", { name: "Publish" }).click();
    await page.getByRole("button", { name: "Publish page" }).click();
    await expect(status).toHaveText("Published");

    await row.getByRole("button", { name: "Draft" }).click();
    await page.getByRole("button", { name: "Move to draft" }).click();
    await expect(status).toHaveText("Draft");

    await row.getByRole("button", { name: "Archive" }).click();
    await page.getByRole("button", { name: "Archive page" }).click();
    await expect(status).toHaveText("Archived");

    await row.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("button", { name: "Delete permanently" }).click();
    // Scoped to the pages table, not the whole page: the success toast also
    // echoes the slug and stays mounted after the row is gone.
    await expect(page.locator('[data-component="PagesCms"]').getByText(testPage.slug)).toHaveCount(0);
  });

  test("keeps Save inside the viewport after scrolling a page editor to the bottom", async ({ page, runId }) => {
    const testPage = await createTestPage(runId);

    for (const viewport of [
      { width: 390, height: 780 },
      { width: 1440, height: 900 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto(`/admin/pages/${testPage.slug}`);
      await expect(page.getByRole("heading", { name: testPage.title }).first()).toBeVisible();

      const content = page.locator(".admin-content");
      await content.evaluate((element) => {
        element.scrollTop = element.scrollHeight;
      });

      const saves = page.getByRole("button", { name: "Save page" });
      await expect.poll(async () => {
        const count = await saves.count();
        for (let index = 0; index < count; index += 1) {
          const box = await saves.nth(index).boundingBox();
          if (!box) continue;
          const inside =
            box.x >= 0 &&
            box.y >= 0 &&
            box.x + box.width <= viewport.width &&
            box.y + box.height <= viewport.height;
          if (inside) return true;
        }
        return false;
      }).toBe(true);
    }
  });
});
