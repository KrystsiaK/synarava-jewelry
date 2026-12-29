import { ProductsCms } from "@/components/admin/products/products-cms";
import { getAdminCatalogListMeta, listAdminProductsPage } from "@/lib/admin/list-products";
import {
  parseAdminProductsListState,
  toAdminProductListFilters,
} from "@/lib/admin/products-list-state";
import { requireAdminSession } from "@/lib/auth/admin-session";
import { getAdminTranslationLocales } from "@/lib/i18n/admin-translation-locales";
import { getCatalogConflictSignals } from "@/lib/shopify/catalog-conflict-signals-server";
import type { CatalogConflictSignals } from "@/lib/shopify/catalog-conflict-signals";

type Props = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function AdminProductsPage({ searchParams }: Props) {
  const session = await requireAdminSession("/admin/products");
  const rawParams = (await searchParams) ?? {};
  const listState = parseAdminProductsListState(rawParams);
  const filters = toAdminProductListFilters(listState);

  const [initialPage, meta, conflictSignals, translationLocales] = await Promise.all([
    listAdminProductsPage({
      filters,
      adminUsername: session.username,
    }),
    getAdminCatalogListMeta(),
    getCatalogConflictSignals(session.username).catch((error): CatalogConflictSignals => {
      console.error("[admin-products] catalog conflict status unavailable", error);
      return { state: "failed", totalCount: null, checkedAt: null, products: {}, recentlyUpdatedProducts: {} };
    }),
    getAdminTranslationLocales(),
  ]);

  return (
    <div className="adm-glass adm-glass--page">
      <ProductsCms
        initialPage={initialPage}
        categories={meta.categories}
        tags={meta.tags}
        collections={meta.collections}
        initialConflictSignals={conflictSignals}
        initialListState={listState}
        translationLocales={translationLocales}
      />
    </div>
  );
}
