import { PagesCms } from "@/components/admin/pages/pages-cms";
import { getAdminCatalogData } from "@/lib/content/catalog";
import { getAdminTranslationLocales } from "@/lib/i18n/admin-translation-locales";
import type { CatalogConflictSignals } from "@/lib/shopify/catalog-conflict-signals";
import { getPageConflictSignals } from "@/lib/shopify/catalog-conflict-signals-server";

export default async function AdminPagesPage() {
  const [{ pages }, conflictSignals, translationLocales] = await Promise.all([
    getAdminCatalogData(),
    getPageConflictSignals().catch((error): CatalogConflictSignals => {
      console.error("[admin/pages] conflict signals failed", error);
      return {
        state: "failed",
        totalCount: null,
        checkedAt: null,
        products: {},
        recentlyUpdatedProducts: {},
      };
    }),
    getAdminTranslationLocales(),
  ]);

  return (
    <div className="adm-glass adm-glass--page">
      <PagesCms
        pages={pages}
        initialConflictSignals={conflictSignals}
        translationLocales={translationLocales}
      />
    </div>
  );
}
