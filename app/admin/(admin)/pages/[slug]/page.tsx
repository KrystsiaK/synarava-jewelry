import Link from "next/link";

import { PageEditRoute } from "@/components/admin/pages/page-route-editor";
import { getAdminCatalogData } from "@/lib/content/catalog";
import { getAdminTranslationLocales } from "@/lib/i18n/admin-translation-locales";
import { defaultSerpHost } from "@/lib/seo/serp-preview";
import type { CatalogConflictSignals } from "@/lib/shopify/catalog-conflict-signals";
import { getPageConflictSignals } from "@/lib/shopify/catalog-conflict-signals-server";

function categoryLeaf(name: string | null | undefined) {
  if (!name) return "";
  const parts = name.split(/[>/]/).map((part) => part.trim()).filter(Boolean);
  return parts.at(-1) ?? name;
}

export default async function EditPagePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [{ pages, products, collections }, conflictSignals, translationLocales] = await Promise.all([
    getAdminCatalogData(),
    getPageConflictSignals().catch((error): CatalogConflictSignals => {
      console.error("[admin/pages/edit] conflict signals failed", error);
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
  const page = pages.find((item) => item.slug === slug);

  if (!page) {
    return (
      <div className="adm-glass adm-glass--page">
        <h1 className="adm-glass__title">Page not found</h1>
        <p className="adm-glass__caption">The page may have been archived, deleted, or moved.</p>
        <Link href="/admin/pages" className="adm-btn-primary">
          Back to pages
        </Link>
      </div>
    );
  }

  return (
    <PageEditRoute
      page={page}
      productOptions={page.slug === "home" ? products
        .filter((product) => product.status === "ACTIVE" && product.visibility === "PUBLIC")
        .map((product) => ({
          id: product.id,
          title: product.name,
          slug: product.slug,
          image: product.media[0]?.url ?? null,
          category: categoryLeaf(product.shopifyCategoryName),
        })) : undefined}
      collectionOptions={page.slug === "home" || page.slug === "collections" ? collections
        .filter((collection) => collection.status === "ACTIVE" && collection.visibility === "PUBLIC")
        .map((collection) => ({
          id: collection.id,
          title: collection.name,
          slug: collection.slug,
          image: collection.heroImageUrl,
        })) : undefined}
      translationLocales={translationLocales}
      initialConflictSignals={conflictSignals}
      serpHost={defaultSerpHost()}
    />
  );
}
