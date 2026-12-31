import type { Page } from "@playwright/test";

import { hasAdminCredentials } from "./support/auth";
import { createTestCollection, testDataPrefix } from "./support/factories";
import { expect, test } from "./support/fixtures";
import { validPngFixture } from "./support/media";

/** Long copy opens in a dialog: the page shows only a preview with an Edit button. */
async function fillLongText(page: Page, label: string, value: string) {
  await page.getByRole("button", { name: `Edit ${label}` }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator(".adm-rich-text-editor__surface").fill(value);
  await dialog.getByRole("button", { name: "Apply changes" }).click();
  await expect(dialog).toHaveCount(0);
}

// Runs in the "chromium-admin" project (see playwright.config.ts), which
// starts every test already authenticated via the storage state produced by
// support/auth.setup.ts.
test.describe("Admin collections CRUD", () => {
  test.beforeEach(() => {
    test.skip(!hasAdminCredentials(), "Local admin credentials are not configured.");
  });

  test("creates a collection from the create form with a hero image", async ({ page, runId }) => {
    const prefix = testDataPrefix(runId);
    const name = `E2E Create Collection ${runId}`;
    const fixture = validPngFixture();

    await page.goto("/admin/collections/new");
    // Name is a controlled locale-switching field with no `name` attribute
    // (see collection-fields.tsx); a hidden mirror carries it. Target the label.
    await page.getByRole("textbox", { name: /^Name/ }).fill(name);
    await page.locator('input[name="slug"]').fill(`${prefix}-collection-create`);
    await page.locator('input[name="code"]').fill("E2E-COL");
    await fillLongText(page, "Collection summary", "E2E collection summary.");
    await fillLongText(page, "Manifesto", "E2E collection manifesto.");
    await fillLongText(page, "Search summary", "E2E search summary.");
    // The draft-autosave (700ms debounce, see use-draft-autosave.ts) can still
    // have a flush in flight or queued right after the fields above are
    // filled. Submitting while one is pending races it: the create below can
    // land correctly and then get silently overwritten by a stale queued
    // autosave reading the just-reset (blank) form. Let the debounce fire and
    // its request(s) fully settle before touching anything else.
    await page.waitForTimeout(750);
    await page.waitForLoadState("networkidle");
    await page.locator('input[name="heroImageFile"]').setInputFiles(fixture.path);
    await page.getByRole("button", { name: "Save collection" }).click();
    await page.getByRole("button", { name: "Create collection" }).click();

    // Excludes "new" itself — the starting URL is /admin/collections/new,
    // which already matches a bare [^/]+ pattern, so waitForURL would
    // resolve immediately without waiting for the actual post-save
    // navigation.
    await page.waitForURL(/\/admin\/collections\/(?!new$)[^/]+$/);
    await expect(page.getByRole("heading", { name }).first()).toBeVisible();
  });

  test("publishes, archives, and deletes a collection from the collections table", async ({ page, runId }) => {
    const collection = await createTestCollection(runId, { status: "DRAFT" });

    await page.goto("/admin/collections");
    const row = page.locator(".adm-catalog-card").filter({ hasText: collection.slug });
    const status = row.locator('[data-role="workflow-status"]');

    await row.getByRole("button", { name: "Publish" }).click();
    await page.getByRole("button", { name: "Publish collection" }).click();
    await expect(status).toHaveText("Published");

    await row.getByRole("button", { name: "Archive" }).click();
    await page.getByRole("button", { name: "Archive collection" }).click();
    await expect(status).toHaveText("Archived");

    await row.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("button", { name: "Delete permanently" }).click();
    // Scoped to the collections table, not the whole page: the success toast
    // also echoes the slug and stays mounted after the row is gone.
    await expect(page.locator('[data-component="CollectionsCms"]').getByText(collection.slug)).toHaveCount(0);
  });
});
