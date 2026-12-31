import Link from "next/link";

import { CollectionEditRoute } from "@/components/admin/collections/collection-route-editor";
import { getAdminCollections } from "@/lib/content/catalog";
import { getAdminTranslationLocales } from "@/lib/i18n/admin-translation-locales";
import type { CatalogConflictSignals } from "@/lib/shopify/catalog-conflict-signals";
import { getCollectionConflictSignals } from "@/lib/shopify/catalog-conflict-signals-server";

export default async function EditCollectionPage({
  params,
}: {
  params: Promise<{ collectionId: string }>;
}) {
  const { collectionId } = await params;
  const [collections, conflictSignals, translationLocales] = await Promise.all([
    getAdminCollections(),
    getCollectionConflictSignals().catch((error): CatalogConflictSignals => {
      console.error("[admin/collections/edit] conflict signals failed", error);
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
  const collection = collections.find((item) => item.id === collectionId);

  if (!collection) {
    return (
      <div className="adm-glass adm-glass--page">
        <h1 className="adm-glass__title">Collection not found</h1>
        <p className="adm-glass__caption">It may have been deleted, or the address is wrong.</p>
        <Link href="/admin/collections" className="adm-btn-primary">
          Back to collections
        </Link>
      </div>
    );
  }

  return (
    <CollectionEditRoute
      collection={collection}
      shopifyChecked={collection.shopifySnapshot != null}
      translationLocales={translationLocales}
      initialConflictSignals={conflictSignals}
    />
  );
}
