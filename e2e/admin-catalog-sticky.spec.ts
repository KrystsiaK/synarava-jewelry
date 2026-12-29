import { hasAdminCredentials } from "./support/auth";
import { createTestProduct } from "./support/factories";
import { expect, test } from "./support/fixtures";

test.describe("Admin catalog sticky header", () => {
  test.beforeEach(() => {
    test.skip(!hasAdminCredentials(), "Local admin credentials are not configured.");
  });

  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ] as const) {
    test(`keeps catalog chrome stuck at ${viewport.width}px`, async ({ page, runId }) => {
      await page.setViewportSize(viewport);
      // An empty catalog does not scroll, so sticky cannot be measured.
      await Promise.all(
        Array.from({ length: 12 }, (_, index) =>
          createTestProduct(runId, { slugSuffix: `sticky-${viewport.width}-${index}` }),
        ),
      );
      await page.goto("/admin/products");
      await expect(page.getByRole("heading", { name: "Catalog" })).toBeVisible();

      const header = page.locator(".adm-catalog__header");
      // Phone layout uses display:contents on the tablist so Conflicts can sit second.
      const tabs = page.getByRole("tab", { name: "All" });
      const search = page.getByLabel("Search");
      const content = page.locator(".admin-content");

      const before = await header.boundingBox();
      const tabsBefore = await tabs.boundingBox();
      expect(before).not.toBeNull();
      expect(tabsBefore).not.toBeNull();

      await content.evaluate((node) => {
        node.scrollTop = 1500;
      });

      const after = await header.boundingBox();
      const tabsAfter = await tabs.boundingBox();
      const searchAfter = await search.boundingBox();
      const contentBox = await content.boundingBox();
      expect(after).not.toBeNull();
      expect(tabsAfter).not.toBeNull();
      expect(searchAfter).not.toBeNull();
      expect(contentBox).not.toBeNull();
      expect(Math.abs((after!.height ?? 0) - (before!.height ?? 0))).toBeLessThanOrEqual(1);

      const visibleHeight = Math.min(after!.y + after!.height, contentBox!.y + contentBox!.height) - Math.max(after!.y, contentBox!.y);
      expect(Math.round(tabsAfter!.y - contentBox!.y)).toBeGreaterThanOrEqual(-1);
      expect(Math.round(searchAfter!.y - contentBox!.y)).toBeGreaterThanOrEqual(-1);

      if (viewport.width >= 768) {
        expect(Math.round(after!.y - contentBox!.y)).toBeLessThanOrEqual(1);
      } else {
        expect(visibleHeight).toBeLessThanOrEqual(150);
      }

      const loadMore = page.getByRole("button", { name: /Scroll for more|Loading more/i });
      if (await loadMore.count()) {
        await loadMore.first().click();
        await content.evaluate((node) => {
          node.scrollTop = 1500;
        });
        const afterMore = await header.boundingBox();
        const contentAfterMore = await content.boundingBox();
        expect(afterMore).not.toBeNull();
        expect(contentAfterMore).not.toBeNull();
        if (viewport.width < 768) {
          const visibleMore = Math.min(afterMore!.y + afterMore!.height, contentAfterMore!.y + contentAfterMore!.height) - Math.max(afterMore!.y, contentAfterMore!.y);
          expect(visibleMore).toBeLessThanOrEqual(150);
        }
      }

      if (viewport.width < 768) {
        await page.getByRole("button", { name: "Filters" }).click();
        await expect(page.getByRole("dialog", { name: "Filters" })).toBeVisible();
        const withFilters = await header.boundingBox();
        const contentWithFilters = await content.boundingBox();
        expect(withFilters).not.toBeNull();
        expect(contentWithFilters).not.toBeNull();
        const visibleFilters = Math.min(withFilters!.y + withFilters!.height, contentWithFilters!.y + contentWithFilters!.height) - Math.max(withFilters!.y, contentWithFilters!.y);
        expect(visibleFilters).toBeLessThanOrEqual(150);
      }
    });
  }
});
