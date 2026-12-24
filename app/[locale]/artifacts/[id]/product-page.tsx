import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { getProductBySlug, listShopProducts } from "@/lib/content/catalog";
import { listShopListingProducts } from "@/lib/content/shop-listing";
import { getShopifyRelatedProductIds } from "@/lib/shopify/recommendations";
import { pickRelatedProducts } from "@/lib/catalog/related-products";
import { getSiteVideos } from "@/lib/site-videos";
import { getRequestLocale, getServerTranslations } from "@/lib/i18n/server";
import { localePath } from "@/lib/i18n/routing";
import { buildAlternates } from "@/lib/seo/alternates";
import { metadataDocumentTitle } from "@/lib/seo/document-title";
import { buildOpenGraphLocales } from "@/lib/seo/open-graph-locale";
import { ProductDetail } from "@/components/artifacts/product-detail";
import { getProductBreadcrumbs } from "@/lib/catalog/product-presentation";
import { hasFitFilm } from "@/lib/catalog/taxonomy";
import { JsonLdScript } from "@/components/seo/json-ld-script";
import { buildProductJsonLd } from "@/lib/seo/product-json-ld";
import { getPublicSiteUrl } from "@/lib/seo/site-url";
import { plainTextFromRichText } from "@/lib/content/rich-text";
import {
  getProductReviewsBundle,
  getViewerPendingDraftsForProduct,
} from "@/lib/content/product-reviews";
import { listPublishedStorefrontReviews } from "@/lib/reviews/queries";
import { toWornByYouReviews } from "@/lib/reviews/worn-by-you";
import { getAnnouncementBarSetting } from "@/lib/content/announcement-bar";
import { createReviewFormTimingToken } from "@/lib/reviews/photo-security";
import { getShopifyCustomerProfile } from "@/lib/shopify/customer-account/api";
import {
  getShopifyCustomerSession,
  hasShopifyCustomerSession,
} from "@/lib/shopify/customer-account/session";
import { shouldRedirectLocalizedHandle } from "@/lib/content/handle-localization";
import {
  getProductIdBySourceSlug,
  listStorefrontPairingPartners,
} from "@/lib/commerce/product-pairing-partners";

type Props = {
  params: Promise<{ slug?: string; id?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [resolved, locale] = await Promise.all([params, getRequestLocale()]);
  const key = resolved.slug ?? resolved.id ?? "";
  const product = await getProductBySlug(key, locale);

  if (!product) return { title: metadataDocumentTitle("Product") };

  const openGraphLocales = await buildOpenGraphLocales(locale);
  const title = metadataDocumentTitle(product.seoTitle || product.title);

  return {
    title,
    description:
      plainTextFromRichText(product.seoDescription) ||
      plainTextFromRichText(product.shortDescription) ||
      plainTextFromRichText(product.description),
    alternates: await buildAlternates(locale, `/products/${product.slug}`, {
      en: `/products/${product.sourceSlug}`,
      pt: `/products/${product.slug}`,
    }),
    openGraph: {
      ...openGraphLocales,
      title: title.absolute,
      url: localePath(locale, `/products/${product.slug}`),
      images: [
        product.image
          ? { url: product.image, width: 1200, height: 630, alt: product.title }
          : { url: "/og-default.jpg", width: 1200, height: 630, alt: product.title },
      ],
    },
  };
}

export default async function ProductDetailPage({ params }: Props) {
  const [resolved, locale] = await Promise.all([params, getRequestLocale()]);
  const key = resolved.slug ?? resolved.id ?? "";
  const [product, videos, isSignedIn] = await Promise.all([
    getProductBySlug(key, locale),
    getSiteVideos(),
    hasShopifyCustomerSession(),
  ]);

  if (!product) notFound();
  if (shouldRedirectLocalizedHandle(locale, key, product.slug)) redirect(localePath(locale, `/products/${product.slug}`));
  const relatedIds = product.shopifyProductId
    ? await getShopifyRelatedProductIds(product.shopifyProductId).catch(() => [])
    : [];
  const [reviewBundle, announcementBar, rankedProducts, categoryProducts] = await Promise.all([
    getProductReviewsBundle(product.sourceSlug, locale),
    getAnnouncementBarSetting(),
    relatedIds.length ? listShopProducts({}, { shopifyProductIds: relatedIds, limit: relatedIds.length, locale }) : Promise.resolve([]),
    product.categorySlug ? listShopProducts({ category: product.categorySlug }, { limit: 9, locale }) : Promise.resolve([]),
  ]);
  const reviews = reviewBundle.display;
  const [otherPublished, listing] = reviews.count === 0
    ? await Promise.all([
        listPublishedStorefrontReviews(locale, 12),
        listShopListingProducts(locale),
      ])
    : [null, []];
  const otherReviews = toWornByYouReviews(otherPublished, listing);
  const relatedProducts = pickRelatedProducts(product, [...rankedProducts, ...categoryProducts], relatedIds);

  const productId = await getProductIdBySourceSlug(product.sourceSlug);
  const pairingPartners = productId
    ? await listStorefrontPairingPartners(productId, locale)
    : [];

  // Same customer resolution as /profile: session → Shopify profile → emailAddress.
  let viewerPendingDrafts: Awaited<ReturnType<typeof getViewerPendingDraftsForProduct>> = [];
  if (isSignedIn && productId) {
    const session = await getShopifyCustomerSession();
    const customer = session ? await getShopifyCustomerProfile(session) : null;
    const customerEmail = customer?.emailAddress?.emailAddress ?? null;
    viewerPendingDrafts = await getViewerPendingDraftsForProduct(
      customerEmail,
      productId,
    );
  }

  const siteUrl = getPublicSiteUrl();
  const productJsonLd = buildProductJsonLd(product, siteUrl, reviewBundle.jsonLd, locale);

  const { t } = await getServerTranslations();
  const breadcrumbs = getProductBreadcrumbs(product, t);
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: breadcrumbs.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.label,
      item: new URL(localePath(locale, item.href ?? `/products/${product.slug}`), siteUrl).toString(),
    })),
  };

  return (
    <>
      <JsonLdScript id="product-json-ld" data={productJsonLd} />
      <JsonLdScript id="product-breadcrumb-json-ld" data={breadcrumbJsonLd} />
      <ProductDetail
        product={product}
        fitVideoSrc={hasFitFilm() ? videos.braceletFilm : undefined}
        reviews={reviews}
        isSignedIn={isSignedIn}
        formTimingToken={createReviewFormTimingToken(product.slug)}
        relatedProducts={relatedProducts}
        pairingPartners={pairingPartners}
        viewerPendingDrafts={viewerPendingDrafts}
        otherReviews={otherReviews}
        // Last Shopify observation = what checkout really charges; our own value is the fallback.
        freeShippingMinimum={
          announcementBar.shopifySnapshot?.freeShippingMinSubtotal ?? announcementBar.threshold
        }
      />
    </>
  );
}
