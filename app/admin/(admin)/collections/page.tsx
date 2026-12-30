import { CollectionsCms } from "@/components/admin/collections/collections-cms";
import { getAdminCollections } from "@/lib/content/catalog";
import { getAdminTranslationLocales } from "@/lib/i18n/admin-translation-locales";
import type { CatalogConflictSignals } from "@/lib/shopify/catalog-conflict-signals";
import { getCollectionConflictSignals } from "@/lib/shopify/catalog-conflict-signals-server";

export default async function AdminCollectionsPage() {
  const [collections, conflictSignals, translationLocales] = await Promise.all([
    getAdminCollections(),
    getCollectionConflictSignals().catch((error): CatalogConflictSignals => {
      console.error("[admin/collections] conflict signals failed", error);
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
      <CollectionsCms
        collections={collections}
        initialConflictSignals={conflictSignals}
        translationLocales={translationLocales}
      />
    </div>
  );
}
