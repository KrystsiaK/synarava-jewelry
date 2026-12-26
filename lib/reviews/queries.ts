import "server-only";

import type { Prisma, ProductReviewStatus } from "@prisma/client";

import { db } from "@/lib/db";
import { toProductReviewsData } from "@/lib/reviews/map-public";
import { EMPTY_PRODUCT_REVIEWS, type ProductReviewsData } from "@/lib/reviews/public";
import { normalizeReviewEmail } from "@/lib/reviews/author";
import { reviewCopyIn } from "@/lib/reviews/translations";

const publishedReviewSelect = {
  id: true,
  rating: true,
  title: true,
  body: true,
  authorName: true,
  status: true,
  verifiedPurchase: true,
  createdAt: true,
  locale: true,
  localeConfirmed: true,
  translations: { select: { locale: true, title: true, body: true } },
  photos: {
    orderBy: { position: "asc" as const },
    select: { id: true, width: true, height: true },
  },
} as const;

async function loadPublishedReviewRows(slug: string) {
  return db.product.findUnique({
    where: { slug },
    select: {
      id: true,
      reviews: {
        where: { status: "PUBLISHED" },
        orderBy: { createdAt: "desc" },
        select: publishedReviewSelect,
      },
    },
  });
}

export async function getPublishedProductReviewsBySlug(
  slug: string,
  visitorLocale?: string | null,
): Promise<ProductReviewsData> {
  const product = await loadPublishedReviewRows(slug);
  if (!product) return EMPTY_PRODUCT_REVIEWS;
  return toProductReviewsData(product.reviews, visitorLocale);
}

/**
 * Published reviews shown away from their own product (Home, About, products
 * without reviews): only in the visitor's language. A review that nobody has
 * translated into it is left out, never shown in a foreign language.
 */
export async function listPublishedStorefrontReviews(
  visitorLocale: string,
): Promise<ProductReviewsData & { productIds: Record<string, string> }> {
  const rows = await db.productReview.findMany({
    where: { status: "PUBLISHED" },
    orderBy: { createdAt: "desc" },
    take: 48,
    select: { ...publishedReviewSelect, productId: true },
  });
  const readable = rows.flatMap((row) => {
    const copy = reviewCopyIn(row, visitorLocale);
    return copy ? [{ ...row, ...copy }] : [];
  });
  return {
    ...toProductReviewsData(readable),
    productIds: Object.fromEntries(readable.map((row) => [row.id, row.productId])),
  };
}

/** UI payload (original plus translation) + original-copy JSON-LD payload from one DB read. */
export async function getPublishedProductReviewsBundle(
  slug: string,
  visitorLocale: string,
): Promise<{ display: ProductReviewsData; jsonLd: ProductReviewsData }> {
  const product = await loadPublishedReviewRows(slug);
  if (!product) {
    return { display: EMPTY_PRODUCT_REVIEWS, jsonLd: EMPTY_PRODUCT_REVIEWS };
  }
  return {
    display: toProductReviewsData(product.reviews, visitorLocale),
    jsonLd: toProductReviewsData(product.reviews),
  };
}

export async function countPendingProductReviews(): Promise<number> {
  return db.productReview.count({ where: { status: "PENDING" } });
}

export type AdminReviewListFilters = {
  q?: string;
  rating?: number;
  page?: number;
  pageSize?: number;
};

export type AdminReviewTranslationItem = {
  locale: string;
  title: string;
  body: string;
};

export type AdminReviewPhotoItem = {
  id: string;
  position: number;
  width: number;
  height: number;
};

export type AdminReviewSignalItem = {
  signal: string;
  createdAt: string;
};

export type AdminReviewListItem = {
  id: string;
  productId: string;
  productSlug: string;
  productName: string;
  productImageUrl: string | null;
  locale: string;
  localeConfirmed: boolean;
  rating: number;
  title: string;
  body: string;
  authorName: string;
  authorEmail: string;
  status: ProductReviewStatus;
  verifiedPurchase: boolean;
  createdAt: string;
  moderatedAt: string | null;
  moderatedBy: string | null;
  translations: AdminReviewTranslationItem[];
  photos: AdminReviewPhotoItem[];
  signals: AdminReviewSignalItem[];
};

export type AdminReviewListPage = {
  items: AdminReviewListItem[];
  total: number;
  page: number;
  pageSize: number;
};

function buildWhere(filters: AdminReviewListFilters): Prisma.ProductReviewWhereInput {
  const where: Prisma.ProductReviewWhereInput = {};
  if (filters.rating) where.rating = filters.rating;
  const q = filters.q?.trim();
  if (q) {
    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { body: { contains: q, mode: "insensitive" } },
      { authorName: { contains: q, mode: "insensitive" } },
      { authorEmail: { contains: q.toLowerCase(), mode: "insensitive" } },
      { product: { name: { contains: q, mode: "insensitive" } } },
      { product: { slug: { contains: q, mode: "insensitive" } } },
    ];
  }
  return where;
}

export async function listAdminProductReviews(
  filters: AdminReviewListFilters = {},
): Promise<AdminReviewListPage> {
  const pageSize = Math.min(Math.max(filters.pageSize ?? 25, 1), 100);
  const page = Math.max(filters.page ?? 1, 1);
  const where = buildWhere(filters);
  const [total, rows] = await Promise.all([
    db.productReview.count({ where }),
    db.productReview.findMany({
      where,
      // Enum order: PENDING, PUBLISHED, HIDDEN. New reviews always land on the first page.
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        product: { select: { id: true, slug: true, name: true, imageUrl: true } },
        translations: { select: { locale: true, title: true, body: true } },
        photos: {
          orderBy: { position: "asc" },
          select: { id: true, position: true, width: true, height: true },
        },
        uploadEvents: {
          orderBy: { createdAt: "desc" },
          take: 20,
          select: { signal: true, createdAt: true },
        },
      },
    }),
  ]);

  return {
    total,
    page,
    pageSize,
    items: rows.map((row) => ({
      id: row.id,
      productId: row.productId,
      productSlug: row.product.slug,
      productName: row.product.name,
      productImageUrl: row.product.imageUrl,
      locale: row.locale,
      localeConfirmed: row.localeConfirmed,
      rating: row.rating,
      title: row.title,
      body: row.body,
      authorName: row.authorName,
      authorEmail: row.authorEmail,
      status: row.status,
      verifiedPurchase: row.verifiedPurchase,
      createdAt: row.createdAt.toISOString(),
      moderatedAt: row.moderatedAt?.toISOString() ?? null,
      moderatedBy: row.moderatedBy,
      translations: row.translations.map((translation) => ({
        locale: translation.locale,
        title: translation.title,
        body: translation.body,
      })),
      photos: row.photos.map((photo) => ({
        id: photo.id,
        position: photo.position,
        width: photo.width,
        height: photo.height,
      })),
      signals: row.uploadEvents.map((event) => ({
        signal: event.signal,
        createdAt: event.createdAt.toISOString(),
      })),
    })),
  };
}

export async function getCustomerLocalReviews(email: string | null | undefined) {
  if (!email?.trim()) return [];
  const authorEmail = normalizeReviewEmail(email);
  return db.productReview.findMany({
    where: { authorEmail },
    orderBy: { createdAt: "desc" },
    include: {
      product: { select: { id: true, slug: true, name: true } },
    },
  });
}

/** Signed-in buyer drafts for one product. PENDING only — never HIDDEN. */
export async function getCustomerPendingReviewsForProduct(
  email: string | null | undefined,
  productId: string,
) {
  if (!email?.trim() || !productId.trim()) return [];
  const authorEmail = normalizeReviewEmail(email);
  return db.productReview.findMany({
    where: {
      authorEmail,
      status: "PENDING",
      productId,
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      rating: true,
      title: true,
      body: true,
      authorName: true,
      createdAt: true,
      photos: {
        orderBy: { position: "asc" },
        select: { id: true, width: true, height: true },
      },
    },
  });
}
