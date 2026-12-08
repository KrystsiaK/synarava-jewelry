"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  motion,
  useScroll,
  useTransform,
  useMotionValueEvent,
  useInView,
  useReducedMotion,
  AnimatePresence,
} from "motion/react";
import Link from "next/link";

import { ProductPurchasePanel } from "@/components/commerce/product-purchase-panel";
import { ProductPairingAwareGallery } from "@/components/commerce/product-pairing-gallery";
import {
  ProductPairingSelectionProvider,
  useOptionalProductPairingSelection,
} from "@/components/commerce/product-pairing-selection";
import { ProductPurchaseSelectionProvider } from "@/components/commerce/product-purchase-selection";
import type { ProductPairingPartner } from "@/lib/commerce/product-pairing-partners";
import { Suspense } from "react";
import { ExpandableText } from "@/components/content/expandable-text";
import { RichText } from "@/components/content/rich-text";
import { trackCommerceEvent } from "@/lib/analytics/commerce";
import { clarityTag } from "@/lib/telemetry/clarity";
import { PerformanceVideo } from "@/components/media/performance-video";
import { DisplayHeading, PrimaryCtaButton, ProductGalleryMedia } from "@/components/ui";
import {
  getProductBreadcrumbs,
  getProductPresentation,
} from "@/lib/catalog/product-presentation";
import type { ProductSummary } from "@/lib/content/catalog";
import { looksLikeHtml, plainTextFromRichText } from "@/lib/content/rich-text";
import { useTranslations } from "@/lib/i18n/context";
import { localePath } from "@/lib/i18n/routing";
import { hasFitFilm } from "@/lib/catalog/taxonomy";
import { characteristicGroupLabel, characteristicUnit } from "@/lib/products/characteristics";
import { normalizeLocale } from "@/lib/i18n/locales";
import { formatDisplayTitle } from "@/lib/ui/display-title-words";
import { ShareNetwork as Share2, Star } from "@phosphor-icons/react/ssr";
import { ProductReviews } from "@/components/reviews/product-reviews";
import { WishlistHeartButton } from "@/components/commerce/wishlist-heart-button";
import { truncateText } from "@/lib/text/truncate";
import { useCanHover } from "@/lib/hooks/use-can-hover";
import type { ProductReviewsData } from "@/lib/reviews/public";
import type { ProductReviewActionState } from "@/app/actions/product-reviews";

const ease = [0.22, 1, 0.36, 1] as const;

/* ─── Share ──────────────────────────────────────────────────────── */
function ShareButton({ title, compact = false }: { title: string; compact?: boolean }) {
  const { t } = useTranslations();
  const [copied, setCopied] = useState(false);

  async function handleShare() {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
      } catch {
        // User cancelled the native share sheet — nothing to do.
      }
      return;
    }
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button
      type="button"
      onClick={handleShare}
      className={`inline-flex items-center text-foreground/68 underline-offset-4 hover:text-couture-red hover:underline ${
        compact ? "gap-1.5 text-xs" : "gap-2 text-sm"
      }`}
    >
      <Share2
        className={`text-couture-red ${compact ? "size-4" : "size-5"}`}
        weight="regular"
        aria-hidden="true"
      />
      {copied ? t("product.linkCopied") : t("product.share")}
    </button>
  );
}

/* ─── Hero ───────────────────────────────────────────────────────── */
function ProductHero({
  product,
  reviews,
  isSignedIn,
}: {
  product: ProductSummary;
  reviews: ProductReviewsData | null;
  isSignedIn: boolean;
}) {
  const { t, locale, plural } = useTranslations();
  const pairing = useOptionalProductPairingSelection();
  const hasPairs = (pairing?.partners.length ?? 0) > 0;
  const heroDescription =
    product.shortDescription.trim() ||
    truncateText(plainTextFromRichText(product.description), 220);
  const breadcrumbs = getProductBreadcrumbs(product, t);

  return (
    <header
      data-component="ProductHero"
      data-pairing={hasPairs ? "true" : undefined}
      className={`bg-background text-foreground max-lg:pt-1 lg:flex lg:min-h-[var(--first-screen-height)] lg:flex-col lg:pt-6 ${
        hasPairs ? "pt-[4.75rem]" : "pt-24 md:pt-28"
      }`}
    >
      <div
        className={`site-shell grid lg:min-h-0 lg:flex-1 lg:grid-cols-12 lg:items-stretch lg:gap-x-10 xl:gap-x-16 ${
          hasPairs
            ? "gap-2 pb-4 pt-0.5 md:pt-1 lg:pt-0 lg:pb-5"
            : "max-lg:gap-3 gap-6 pb-10 pt-3 md:pt-5 lg:pt-0 lg:pb-5"
        }`}
      >
        <motion.div
          className="max-lg:order-1 lg:order-2 lg:col-span-7 lg:col-start-6 lg:min-h-0"
          initial={{ opacity: 0, scale: 0.985 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.75, ease }}
        >
          <ProductPairingAwareGallery product={product} />
        </motion.div>

        <motion.div
          className="flex max-lg:order-2 flex-col lg:col-span-5 lg:order-1 lg:row-start-1 lg:h-full lg:min-h-0"
        >
          <div className="flex flex-col max-lg:contents lg:min-h-0 lg:flex-1 lg:justify-between">
            <div className="order-2 lg:order-1">
              <motion.nav
                aria-label="Breadcrumb"
                className={`flex items-center gap-2 text-[0.65rem] font-sans font-semibold uppercase tracking-[0.18em] text-foreground/52 md:text-[0.68rem] ${
                  hasPairs ? "mb-1 md:mb-1.5" : "mb-3 md:mb-4"
                }`}
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.7, ease }}
              >
                <ol className="flex min-w-0 flex-wrap items-center gap-2">
                  {breadcrumbs.map((item, index) => (
                    <li key={`${item.label}-${index}`} className="flex min-w-0 items-center gap-2">
                      {index > 0 ? <span className="text-foreground/20" aria-hidden="true">/</span> : null}
                      {item.href ? (
                        <Link href={localePath(locale, item.href)} className="transition-colors hover:text-couture-red">
                          {item.label}
                        </Link>
                      ) : (
                        <span className="max-w-48 truncate text-foreground/60" aria-current="page">
                          {item.label}
                        </span>
                      )}
                    </li>
                  ))}
                </ol>
              </motion.nav>

              <DisplayHeading
                reveal
                text={product.title}
                accentClassName="italic text-couture-red"
                className={`text-balance tracking-[-0.035em] leading-[1] max-lg:leading-[0.95] ${
                  hasPairs
                    ? "max-w-[16ch] text-[clamp(1.7rem,3.1vw,2.65rem)]"
                    : "max-w-[12ch] text-[clamp(1.85rem,7vw,2.35rem)] lg:text-[clamp(2.4rem,min(5.5vw,8svh),5.5rem)] lg:[&_.type-reveal]:my-0 lg:[&_.type-reveal]:py-0"
                }`}
              />

              {heroDescription ? (
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.8, ease, delay: 0.55 }}
                >
                  <ExpandableText
                    summary={heroDescription}
                    description={product.description}
                    className={
                      hasPairs
                        ? "mt-1 max-w-[60ch] md:mt-1.5"
                        : "mt-4 max-w-[60ch] md:mt-6 lg:mt-3"
                    }
                  />
                </motion.div>
              ) : null}

              <motion.div
                className={`flex flex-wrap items-center ${
                  hasPairs
                    ? "mt-0.5 gap-x-3 gap-y-1 text-xs md:mt-1"
                    : "mt-3 gap-4 md:mt-4"
                }`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.7, ease, delay: 0.68 }}
              >
                {reviews?.average != null && reviews.count > 0 ? (
                  <a
                    href="#reviews"
                    className="inline-flex items-center gap-2 text-sm text-foreground/68 underline-offset-4 hover:text-couture-red hover:underline"
                  >
                    <Star className="size-5 text-couture-red" weight="fill" aria-hidden="true" />
                    <span className="font-semibold tabular-nums">{reviews.average.toFixed(1)}</span>
                    <span>· {plural("reviews.count", reviews.count)}</span>
                  </a>
                ) : null}
                <ShareButton title={product.title} compact={hasPairs} />
                <WishlistHeartButton productSlug={product.slug} isSignedIn={isSignedIn} />
              </motion.div>
            </div>

            <motion.div
              className={
                hasPairs
                  ? "order-1 max-lg:mt-0 lg:order-2 md:max-lg:mt-2"
                  : "order-1 max-lg:-mt-1 lg:order-2 mt-7 md:mt-9 lg:mt-0"
              }
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease, delay: 0.2 }}
            >
              <ProductPurchasePanel product={product} mobileBelowGallery />
            </motion.div>
          </div>

          {!hasPairs ? (
            <motion.div
              className="order-3 lg:order-3 mt-8 lg:mt-6"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease, delay: 0.55 }}
            >
              <ProductSpecifications product={product} />
            </motion.div>
          ) : null}
        </motion.div>

        {hasPairs ? (
          <motion.div
            className="order-4 lg:col-span-12 lg:order-3"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease, delay: 0.4 }}
          >
            <ProductPairingDetails product={product} />
          </motion.div>
        ) : null}
      </div>
    </header>
  );
}

function ProductDetailColumn({
  product,
  headingIdPrefix = "",
  variant = "partner",
  showImage = true,
}: {
  product: ProductSummary;
  headingIdPrefix?: string;
  /** MAIN product omits link / ExpandableText (header already shows them). */
  variant?: "main" | "partner";
  /** MAIN shows its thumbnail only beside a selected partner, so both columns match. */
  showImage?: boolean;
}) {
  const { locale } = useTranslations();
  const summary =
    product.shortDescription.trim() ||
    truncateText(plainTextFromRichText(product.description), 220);
  const isMain = variant === "main";
  const title = formatDisplayTitle(product.title);

  return (
    <article data-component="ProductDetailColumn" className="min-w-0 space-y-5">
      <div className="flex items-start gap-4">
        {showImage && product.image ? (
          <span className="relative size-16 shrink-0 overflow-hidden bg-surface sm:size-20">
            <Image
              src={product.image}
              alt=""
              fill
              sizes="80px"
              className="object-cover"
            />
          </span>
        ) : null}
        <div className="min-w-0">
          <DisplayHeading
            as="h3"
            className="text-[clamp(1.35rem,2.5vw,1.85rem)] leading-none text-foreground"
          >
            {isMain ? (
              title
            ) : (
              <Link
                href={localePath(locale, `/products/${product.slug}`)}
                className="underline-offset-4 hover:text-couture-red hover:underline"
              >
                {title}
              </Link>
            )}
          </DisplayHeading>
        </div>
      </div>

      {!isMain && (summary || product.description) ? (
        <ExpandableText
          summary={summary || plainTextFromRichText(product.description)}
          description={product.description || summary}
        />
      ) : null}

      <ProductSpecifications
        product={product}
        headingIdPrefix={headingIdPrefix}
        showHeading={false}
      />
    </article>
  );
}

/** Full-width “Details that matter” — product + selected pair side by side. */
export function ProductPairingDetails({ product }: { product: ProductSummary }) {
  const pairing = useOptionalProductPairingSelection();
  const { t } = useTranslations();
  const partner = pairing?.selectedPartner?.product ?? null;

  return (
    <section
      data-component="ProductPairingDetails"
      className="border-t border-foreground/14 pt-8"
      aria-label={t("product.specifications.title")}
    >
      <DisplayHeading
        as="h2"
        text={t("product.specifications.title")}
        className="text-[clamp(1.6rem,3vw,2.25rem)] leading-none text-foreground"
      />
      <div
        className={`mt-8 grid gap-10 ${partner ? "lg:grid-cols-2 lg:gap-12" : ""}`}
      >
        <ProductDetailColumn product={product} variant="main" showImage={Boolean(partner)} />
        {partner ? (
          <ProductDetailColumn
            product={partner}
            headingIdPrefix={`partner-${partner.slug}-`}
            variant="partner"
          />
        ) : null}
      </div>
    </section>
  );
}

export function ProductSpecifications({
  product,
  headingIdPrefix = "",
  showHeading = true,
}: {
  product: ProductSummary;
  /** Avoid duplicate spec-* ids when a partner block sits beside the product. */
  headingIdPrefix?: string;
  /** When false, render characteristic groups only (shared Details heading lives above). */
  showHeading?: boolean;
}) {
  const { t, locale } = useTranslations();
  const presentation = getProductPresentation(t);
  type SpecificationRow = {
    label: string;
    value: string;
    key?: string;
    characteristic?: ProductSummary["characteristics"][number];
  };
  const groups = new Map<string, SpecificationRow[]>();
  const add = (group: string, row: SpecificationRow) => {
    if (!row.value.trim()) return;
    groups.set(group, [...(groups.get(group) ?? []), row]);
  };

  product.characteristics.forEach((characteristic, index) => {
    const attribute = product.attributes[index];
    if (!attribute?.value) return;
    add(characteristicGroupLabel(characteristic.group, locale), { ...attribute, key: characteristic.key, characteristic });
  });
  if (product.characteristics.length === 0) {
    for (const attribute of product.attributes) add(t("product.specifications.productDetails"), attribute);
    if (product.attributes.length === 0 && product.materialLine) {
      add(t("product.specifications.materialsConstruction"), { label: t("product.specifications.materialComposition"), value: product.materialLine });
    }
  }
  if (product.vendor) add(t("product.specifications.productDetails"), { label: t("product.specifications.brand"), value: product.vendor });
  if (product.productType) {
    // `toSummary` already ran localizeShopFacetValue (+ taxonomy overlays).
    // Do not re-localize — a second pass would look up the translated string.
    add(t("product.specifications.productDetails"), {
      label: t("product.specifications.productType"),
      value: product.productType,
    });
  }
  if (product.sku) add(t("product.specifications.productDetails"), { label: t("product.specifications.sku"), value: product.sku });
  const primaryVariant = product.variantDetails[0];
  if (primaryVariant?.barcode) add(t("product.specifications.productDetails"), { label: t("product.specifications.barcode"), value: primaryVariant.barcode });
  if (primaryVariant?.weightGrams != null) {
    const unit = characteristicUnit("g", normalizeLocale(locale));
    add(
      t("product.specifications.dimensionsFit"),
      {
        label: t("product.specifications.weight"),
        value: `${primaryVariant.weightGrams} ${unit}`,
      },
    );
  }
  for (const field of product.publicMetafields ?? []) {
    add(t("product.specifications.additionalDetails"), field);
  }

  const priorityIndex = new Map(
    presentation.priorityCharacteristicKeys.map((key, index) => [key, index]),
  );
  const specificationGroups = [...groups.entries()].sort(([, rowsA], [, rowsB]) => {
    const rank = (rows: SpecificationRow[]) => Math.min(
      ...rows.map((row) => row.key == null ? Number.POSITIVE_INFINITY : priorityIndex.get(row.key) ?? Number.POSITIVE_INFINITY),
    );
    return rank(rowsA) - rank(rowsB);
  });
  if (specificationGroups.length === 0 && !product.categoryName) return null;

  return (
    <section
      data-component="ProductSpecifications"
      className={showHeading ? "border-t border-foreground/14 pt-6" : undefined}
    >
      {showHeading ? (
        <>
          <p className="label-mono text-couture-red">{t("product.specifications.eyebrow")}</p>
          <DisplayHeading
            as="h2"
            text={t("product.specifications.title")}
            className="mt-3 text-[clamp(1.6rem,3vw,2.25rem)] leading-none text-foreground"
          />
        </>
      ) : null}
      {product.categoryName ? (
        <p className={showHeading ? "mt-3 text-sm text-foreground/70" : "text-sm text-foreground/70"}>
          {product.categoryName}
        </p>
      ) : null}

      {specificationGroups.length > 0 ? (
        <div className={`${showHeading || product.categoryName ? "mt-6" : ""} grid content-start gap-7`}>
          {specificationGroups.map(([group, rows]) => {
            const headingId = `${headingIdPrefix}spec-${group.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`;
            return (
            <section key={group} aria-labelledby={headingId}>
              <h3
                id={headingId}
                className="mb-2 font-serif text-lg text-foreground/88"
              >
                {group}
              </h3>
              <dl className="grid border-t border-foreground/12">
                {rows.map((row) => (
                  <div
                    key={`${row.label}-${row.value}`}
                    className="grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-4 border-b border-foreground/12 py-3"
                  >
                    <dt className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-foreground/45">
                      {row.label}
                    </dt>
                    <dd className="flex items-start justify-between gap-3 text-sm leading-5 text-foreground/82">
                      <span>
                        {row.characteristic?.valueType === "BOOLEAN" && row.characteristic.booleanValue
                          ? t("product.specifications.yes")
                          : looksLikeHtml(row.value)
                            ? <RichText content={row.value} />
                            : row.value}
                      </span>
                      {row.characteristic?.certificateUrl ? (
                        <a
                          href={row.characteristic.certificateUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="shrink-0 text-xs font-semibold uppercase tracking-[0.12em] text-couture-red underline-offset-4 hover:underline"
                        >
                          {t("product.specifications.certificate")}
                        </a>
                      ) : null}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}

/* ─── Materials strip ────────────────────────────────────────────── */
function MaterialsScrollSection({ product }: { product: ProductSummary }) {
  const ref = useRef<HTMLElement>(null);
  const [activeMaterial, setActiveMaterial] = useState(0);
  const reduceMotion = useReducedMotion() ?? false;
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end end"],
  });
  const trackX = useTransform(scrollYProgress, [0, 1], ["0%", "-66.6667%"]);

  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    const next = Math.min(
      product.materials.length - 1,
      Math.round(latest * (product.materials.length - 1)),
    );
    setActiveMaterial((current) => (current === next ? current : next));
  });

  return (
    <section data-component="MaterialsScrollSection"
      ref={ref}
      className={
        reduceMotion
          ? "relative overflow-hidden bg-surface py-20"
          : "relative h-[calc(100svh_+_164vw_+_48px)] overflow-clip bg-surface md:h-[calc(100svh_+_116vw_+_48px)] lg:h-[calc(100svh_+_88vw_+_48px)] xl:h-[calc(100svh_+_76vw_+_48px)]"
      }
    >
      <div
        className={
          reduceMotion
            ? "relative"
            : "sticky top-0 flex h-screen flex-col justify-center overflow-hidden pb-8 pt-28"
        }
      >
        <div className="site-shell mb-8 flex items-end justify-between gap-6 md:mb-10">
          <div>
            <p className="label-mono mb-3 text-couture-red">{product.materialsEyebrow}</p>
            <DisplayHeading
              as="h2"
              text={product.materialsTitle}
              className="text-balance text-[clamp(2rem,4vw,3.4rem)] leading-none"
            />
          </div>
          <p className="label-mono shrink-0 text-foreground/45">
            {String(activeMaterial + 1).padStart(2, "0")} / {String(product.materials.length).padStart(2, "0")}
          </p>
        </div>

        <div className="site-shell mb-7 h-px bg-foreground/10">
          <motion.div
            className="h-full origin-left bg-couture-red"
            style={reduceMotion ? undefined : { scaleX: scrollYProgress }}
          />
        </div>

        <motion.div
          className={
            reduceMotion
              ? "site-shell grid gap-8"
              : "flex w-max gap-6 pl-5 pr-5 md:pl-[4vw] md:pr-[4vw]"
          }
          style={reduceMotion ? undefined : { x: trackX }}
        >
          {product.materials.map((item, index) => (
            <article
              key={item.title}
              className={
                reduceMotion
                  ? "grid gap-5 border-t border-foreground/10 pt-6 md:grid-cols-2"
                  : "grid h-[62vh] min-h-[31rem] w-[82vw] shrink-0 grid-rows-[minmax(0,1fr)_auto] overflow-hidden bg-background/35 md:h-[66vh] md:w-[58vw] lg:w-[44vw] xl:w-[38vw]"
              }
            >
              <div className="artifact-hover-image-wrap relative min-h-[18rem] overflow-hidden bg-charcoal">
                <Image
                  src={item.image}
                  alt={item.title}
                  fill
                  sizes="(max-width: 768px) 82vw, 58vw"
                  className="artifact-hover-image object-cover md:grayscale contrast-[1.06] transition-[filter,transform] duration-700 hover:scale-[1.025] md:hover:grayscale-0"
                />
                <span className="absolute bottom-5 right-5 font-serif text-7xl leading-none text-white/15">
                  {String(index + 1).padStart(2, "0")}
                </span>
              </div>
              <div className="flex items-start justify-between gap-8 border-t border-foreground/10 px-6 py-6 md:px-8">
                <div>
                  <h3 className="label-caps text-foreground">{item.title}</h3>
                  <RichText
                    content={item.body}
                    className="mt-3 max-w-md text-base leading-[1.75] text-foreground/65"
                  />
                </div>
                <span className="mt-1 h-2 w-2 shrink-0 rotate-45 border border-couture-red" />
              </div>
            </article>
          ))}
        </motion.div>
      </div>
    </section>
  );
}

function MaterialsSection({ product }: { product: ProductSummary }) {
  if (
    product.materials.length === 0 ||
    !product.materialsEyebrow ||
    !product.materialsTitle
  ) {
    return null;
  }

  return <MaterialsScrollSection product={product} />;
}

/* ─── Symbolism ──────────────────────────────────────────────────── */
function SymbolismScrollSection({
  product,
  materialTerms,
  symbolismImage,
}: {
  product: ProductSummary;
  materialTerms: string[];
  symbolismImage: string;
}) {
  const ref = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion() ?? false;
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const imgScale = useTransform(scrollYProgress, [0, 1], [1.035, 0.995]);
  const symbolismPlain = plainTextFromRichText(product.symbolismBody);
  const symbolismIsHtml = looksLikeHtml(product.symbolismBody);
  const bodyLead = symbolismIsHtml ? "" : symbolismPlain.charAt(0);
  const bodyRemainder = symbolismIsHtml ? "" : symbolismPlain.slice(1);

  return (
    <section data-component="SymbolismScrollSection" ref={ref} className="overflow-clip border-y border-foreground/10 bg-surface py-24 md:py-36">
      <div className="site-shell">
        <header className="grid gap-8 border-b border-foreground/15 pb-9 md:grid-cols-12 md:items-end md:pb-12">
          <div className="md:col-span-9">
            <DisplayHeading
              as="h2"
              text={product.symbolismLabel}
              className="text-balance text-[clamp(3.6rem,9vw,6rem)] leading-[0.84] tracking-[-0.035em]"
            />
          </div>
        </header>

        <div className="grid border-b border-foreground/15 lg:grid-cols-[minmax(0,1fr)_15rem]">
          <figure className="border-foreground/15 py-6 lg:border-r lg:py-9 lg:pr-9">
            <div className="relative aspect-[4/3] overflow-hidden md:aspect-[16/9]">
              <motion.div
                className="relative h-full w-full will-change-transform"
                style={reduceMotion ? undefined : { scale: imgScale }}
              >
                <Image
                  src={symbolismImage}
                  alt={`${product.title} shown as an editorial detail`}
                  fill
                  sizes="(max-width: 1024px) 100vw, 75vw"
                  className="object-cover md:grayscale md:contrast-[1.08]"
                />
              </motion.div>
              <div className="pointer-events-none absolute inset-4 border border-white/25 md:inset-6" />
            </div>
            {product.collectionName ? (
              <figcaption className="mt-4 text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-foreground/45">
                {product.collectionName}
              </figcaption>
            ) : null}
          </figure>

          <aside className="grid grid-cols-3 border-t border-foreground/15 lg:grid-cols-1 lg:border-t-0">
            {materialTerms.map((term, index) => (
              <div
                key={term}
                className="flex min-h-24 items-center border-foreground/15 px-3 py-5 not-last:border-r lg:min-h-0 lg:px-7 lg:not-last:border-b lg:not-last:border-r-0"
              >
                <span className="mr-3 text-[0.62rem] font-semibold text-couture-red">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-foreground/70 md:text-xs">
                  {term}
                </span>
              </div>
            ))}
          </aside>
        </div>

        <div className="border-b border-foreground/15 py-10 md:py-14">
          <div className="flex flex-col gap-2 md:gap-0">
            {materialTerms.map((term, index) => (
              <DisplayHeading
                key={`${term}-display`}
                as="h2"
                className={
                  index === 0
                    ? "text-[clamp(2.8rem,7vw,5.6rem)] leading-[0.9] tracking-[-0.035em]"
                    : index === 1
                      ? "self-end text-[clamp(3.2rem,8vw,6rem)] italic leading-[0.86] tracking-[-0.035em] text-couture-red md:pr-[8vw]"
                      : "max-w-full text-[clamp(1.85rem,5vw,4.5rem)] font-light uppercase leading-[1.05] tracking-[0.08em] text-foreground/75"
                }
              >
                {term}
                <span className="text-couture-red">.</span>
              </DisplayHeading>
            ))}
          </div>
        </div>

        <div className="grid gap-12 pt-12 md:grid-cols-12 md:gap-8 md:pt-16">
          <div className="md:col-span-5">
            <RichText
              content={product.symbolismBody2}
              className="max-w-md text-pretty font-serif text-[clamp(1.75rem,3.5vw,3rem)] italic leading-[1.18] text-foreground/92"
            />
          </div>
          <div className="md:col-span-6 md:col-start-7">
            {symbolismIsHtml ? (
              <RichText
                content={product.symbolismBody}
                className="max-w-2xl text-pretty text-base leading-[1.85] text-foreground/68 md:text-lg"
              />
            ) : (
              <p className="max-w-2xl text-pretty text-base leading-[1.85] text-foreground/68 md:text-lg">
                {bodyLead ? (
                  <span className="float-left mr-3 mt-1 font-serif text-6xl leading-[0.72] text-couture-red">
                    {bodyLead}
                  </span>
                ) : null}
                {bodyRemainder}
              </p>
            )}
            <div className="mt-10 flex items-center gap-4" aria-hidden="true">
              <span className="h-px w-14 bg-foreground/20" />
              <span className="h-2 w-2 rotate-45 border border-couture-red" />
              <span className="h-px flex-1 bg-foreground/10" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function SymbolismSection({ product }: { product: ProductSummary }) {
  const materialTerms = product.symbolismTitle
    .split(",")
    .map((term) => term.trim())
    .filter(Boolean);
  const symbolismImage = product.lookbook[0]?.src || product.image;

  if (
    !product.symbolismLabel ||
    materialTerms.length === 0 ||
    !product.symbolismBody ||
    !product.symbolismBody2 ||
    !symbolismImage
  ) {
    return null;
  }

  return (
    <SymbolismScrollSection
      product={product}
      materialTerms={materialTerms}
      symbolismImage={symbolismImage}
    />
  );
}

/* ─── Craftsmanship / Stats editorial section ───────────────────── */
function CraftSection({ product, fitVideoSrc }: { product: ProductSummary; fitVideoSrc?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const reduceMotion = useReducedMotion() ?? false;
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);

  async function toggleVideo() {
    const video = videoRef.current;
    if (!video) return;

    if (video.paused) {
      await video.play();
    } else {
      video.pause();
    }
  }

  const processMedia = fitVideoSrc || product.process.mediaImage;
  const processMediaLabel = hasFitFilm() ? "Fit film" : "Process film";
  const processMediaAlt = hasFitFilm()
    ? `${product.title} worn on the body`
    : `${product.title} in use`;
  if (!product.process.eyebrow || !product.process.title) {
    return null;
  }

  return (
    <section data-component="CraftSection" className="product-craft-section relative overflow-clip border-y border-stroke bg-surface py-24 text-foreground md:py-36">
      <div className="site-shell">
        <header className="grid gap-8 pb-10 md:grid-cols-12 md:items-end md:pb-14">
          <div className="md:col-span-8">
            <p className="mb-5 text-xs font-semibold uppercase tracking-[0.22em] text-couture-red">
              {product.process.eyebrow}
            </p>
            <DisplayHeading
              as="h2"
              text={product.process.title}
              className="text-balance text-[clamp(3.3rem,7.5vw,6rem)] leading-[0.9] tracking-[-0.035em]"
            />
          </div>
          {product.shortDescription ? (
            <RichText
              content={product.shortDescription}
              className="max-w-sm text-pretty text-base leading-8 text-foreground/62 md:col-span-4 md:pb-1"
            />
          ) : null}
        </header>

        <figure className="border-y border-foreground/12 py-5 md:py-8">
          {processMedia ? <div className="relative aspect-[4/5] overflow-hidden bg-charcoal md:aspect-[16/9]">
            {fitVideoSrc ? (
              <PerformanceVideo
                ref={videoRef}
                className="h-full w-full object-cover md:grayscale md:contrast-[1.08]"
                src={fitVideoSrc}
                poster={product.process.mediaImage || undefined}
                autoPlay={!reduceMotion}
                muted
                loop
                playsInline
                preload="metadata"
                onPlay={() => setIsVideoPlaying(true)}
                onPause={() => setIsVideoPlaying(false)}
                aria-label={processMediaAlt}
              />
            ) : product.process.mediaImage ? (
              <Image src={product.process.mediaImage} alt={processMediaAlt} fill sizes="100vw" className="object-cover md:grayscale md:contrast-[1.08]" />
            ) : null}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/10" />
            <div className="pointer-events-none absolute inset-4 border border-white/20 md:inset-7" />
            <p className="absolute left-7 top-7 text-[0.65rem] font-semibold uppercase tracking-[0.22em] text-white/72 md:left-11 md:top-11">
              {processMediaLabel}{product.series ? ` / ${product.series}` : ""}
            </p>
            {fitVideoSrc ? <button
              type="button"
              onClick={toggleVideo}
              aria-pressed={isVideoPlaying}
              aria-label={isVideoPlaying ? "Pause fit film" : "Play fit film"}
              className="absolute bottom-7 right-7 flex min-h-12 items-center gap-3 border border-white/30 bg-black/35 px-5 text-xs font-semibold uppercase tracking-[0.18em] text-white backdrop-blur-sm transition-[background-color,border-color,transform] duration-200 hover:border-white/55 hover:bg-black/55 active:scale-[0.97] md:bottom-11 md:right-11"
            >
              <span className="flex h-5 w-5 items-center justify-center" aria-hidden="true">
                {isVideoPlaying ? (
                  <span className="flex gap-1">
                    <span className="h-3.5 w-0.5 bg-current" />
                    <span className="h-3.5 w-0.5 bg-current" />
                  </span>
                ) : (
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                )}
              </span>
              {isVideoPlaying ? "Pause" : "Play"}
            </button> : null}
          </div> : null}
          {product.process.stats.length > 0 ? (
            <figcaption className={`grid gap-5 sm:grid-cols-2 lg:grid-cols-4 ${processMedia ? "pt-5 md:pt-7" : "py-3"}`}>
              {product.process.stats.map((stat) => (
                <div key={`${stat.value}-${stat.label}`} className="border-t border-foreground/15 pt-4">
                  <p className="font-serif text-3xl text-foreground">{stat.value}</p>
                  <p className="mt-2 text-xs font-semibold uppercase tracking-[0.16em] text-foreground/48">
                    {stat.label}
                  </p>
                </div>
              ))}
            </figcaption>
          ) : null}
        </figure>

        {product.shortDescription ? (
          <div className="grid gap-8 pt-10 md:grid-cols-12 md:items-center md:pt-14">
            <div className="md:col-span-7">
              <RichText
                content={product.shortDescription}
                className="max-w-2xl text-pretty text-base leading-8 text-foreground/65"
              />
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

/* ─── Lookbook ───────────────────────────────────────────────────── */
function lookbookClasses(index: number, item: ProductSummary["lookbook"][number], total: number) {
  if (item.featured || index === 0) {
    return "md:col-span-2 md:row-span-2";
  }

  if (index === 1) {
    return "md:col-span-2";
  }

  if (total === 3 && index === 2) {
    return "col-span-2 md:col-span-2";
  }

  return "";
}

function LookbookSection({ product }: { product: ProductSummary }) {
  const ref = useRef<HTMLElement>(null);
  const isInView = useInView(ref, { once: true, margin: "-8%" });
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const canHover = useCanHover();

  if (
    product.lookbook.length === 0 ||
    !product.lookbookEyebrow ||
    !product.lookbookTitle
  ) {
    return null;
  }

  return (
    <section data-component="LookbookSection" ref={ref} className="site-shell py-20 md:py-32">
      <motion.div
        className="mb-10 flex items-end justify-between md:mb-14"
        initial={{ opacity: 0, y: 20 }}
        animate={isInView ? { opacity: 1, y: 0 } : {}}
        transition={{ duration: 0.7, ease }}
      >
        <div>
          <p className="label-mono mb-2 text-couture-red">{product.lookbookEyebrow}</p>
          <DisplayHeading
            as="h2"
            text={product.lookbookTitle}
            className="text-[clamp(1.6rem,3vw,2.4rem)] leading-[1.12]"
          />
        </div>
        <p className="hidden label-mono text-foreground/35 md:block">
          {product.lookbook.length} images
        </p>
      </motion.div>

      <div className="grid grid-cols-2 gap-3 md:h-[52rem] md:grid-cols-4 md:grid-rows-2 md:gap-4">
        {product.lookbook.map((item, i) => (
          <motion.div
            key={i}
            className={`relative overflow-hidden bg-black/5 aspect-square md:aspect-auto ${lookbookClasses(i, item, product.lookbook.length)}`}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={isInView ? { opacity: 1, scale: 1 } : {}}
            transition={{ duration: 0.85, ease, delay: i * 0.1 }}
            onHoverStart={() => setHoveredIdx(i)}
            onHoverEnd={() => setHoveredIdx(null)}
          >
            <motion.div
              className="relative h-full w-full"
              animate={{
                filter:
                  !canHover || hoveredIdx === i
                    ? "grayscale(0%) contrast(1.08)"
                    : "grayscale(40%) contrast(1.02)",
              }}
              transition={{ duration: 0.5 }}
            >
              <Image
                className="object-cover"
                src={item.src}
                alt={item.label || `Lookbook ${i + 1}`}
                fill
                sizes="(max-width: 768px) 100vw, 33vw"
              />
            </motion.div>
            {/* Hover overlay */}
            <AnimatePresence>
              {hoveredIdx === i && (
                <motion.div
                  className="absolute inset-0"
                  style={{ background: "linear-gradient(to top, rgba(0,0,0,0.45) 0%, transparent 55%)" }}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.35 }}
                />
              )}
            </AnimatePresence>
            {item.label && (
              <div className="absolute bottom-4 left-4 md:bottom-6 md:left-6">
                <motion.span
                  className="label-mono text-white/80 text-[0.7rem]"
                  initial={{ opacity: 0, y: 8 }}
                  animate={isInView ? { opacity: 1, y: 0 } : {}}
                  transition={{ duration: 0.6, ease, delay: 0.5 + i * 0.1 }}
                >
                  {item.label}
                </motion.span>
              </div>
            )}
            {/* Red sweep on hover */}
            <motion.div
              className="absolute bottom-0 left-0 h-0.5 bg-couture-red"
              animate={{ width: hoveredIdx === i ? "100%" : "0%" }}
              transition={{ duration: 0.4, ease }}
            />
          </motion.div>
        ))}
      </div>
    </section>
  );
}

/* ─── Related products ───────────────────────────────────────────── */
function RelatedProductCard({ product }: { product: ProductSummary }) {
  const { locale } = useTranslations();

  return (
    <Link
      href={localePath(locale, `/products/${product.slug}`)}
      className="group block w-[min(76vw,19rem)] shrink-0 snap-start md:w-[21rem]"
    >
      <ProductGalleryMedia
        src={product.image}
        alt={product.title}
        sizes="(max-width: 767px) 76vw, 336px"
        aspectClassName="aspect-[4/5]"
        rail
      >
        <p className="product-media-scrim__title font-serif text-2xl leading-tight">
          {formatDisplayTitle(product.title)}
        </p>
        <p className="product-media-scrim__meta mt-2 text-xs font-semibold uppercase tracking-[0.14em]">
          {product.price}
        </p>
      </ProductGalleryMedia>
    </Link>
  );
}

function RelatedProductsSection({ products }: { products: ProductSummary[] }) {
  const { t } = useTranslations();
  if (products.length === 0) return null;

  return (
    <section data-component="RelatedProductsSection" className="border-t border-foreground/[0.06] bg-background py-20 md:py-28">
      <div className="site-shell">
        <DisplayHeading
          as="h2"
          text={t("product.relatedTitle")}
          className="mb-8 text-[clamp(2rem,4vw,3.5rem)] leading-[1.12] md:mb-10"
        />
        <div className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-3 md:gap-6">
          {products.map((product) => (
            <RelatedProductCard key={product.slug} product={product} />
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─── CTA footer ─────────────────────────────────────────────────── */
function ProductFooter({ product }: { product: ProductSummary }) {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true, margin: "-10%" });
  const { locale, t } = useTranslations();

  if (!product.collectionSlug || !product.collectionName) {
    return null;
  }

  return (
    <div data-component="ProductFooter" ref={ref} className="relative overflow-hidden border-t border-foreground/[0.06] bg-surface py-20 md:py-28">
      {/* Ghost text */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
        <span
          className="select-none font-serif leading-none text-foreground"
          style={{ fontSize: "clamp(4rem,14vw,12rem)", opacity: 0.022, whiteSpace: "nowrap" }}
        >
          {t("product.continueExploring.archiveGhost")}
        </span>
      </div>

      <div className="site-shell relative z-10 flex flex-col items-center gap-8 text-center">
        <motion.div
          className="flex items-center gap-5"
          initial={{ opacity: 0 }}
          animate={isInView ? { opacity: 1 } : {}}
          transition={{ duration: 0.7, ease }}
        >
          <div className="h-px w-14 bg-foreground/15" />
          <div className="h-2 w-2 rotate-45 border border-couture-red" />
          <div className="h-px w-14 bg-foreground/15" />
        </motion.div>

        <motion.p
          className="label-mono text-couture-red"
          initial={{ opacity: 0, y: 12 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.7, ease, delay: 0.1 }}
        >
          {t("product.continueExploring.partOf", { name: product.collectionName })}
        </motion.p>

        <motion.h2
          className="max-w-xl font-serif leading-[1.05]"
          style={{ fontSize: "clamp(1.8rem,4vw,3rem)" }}
          initial={{ opacity: 0, y: 20 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.85, ease, delay: 0.18 }}
        >
          {t("product.continueExploring.title")}
        </motion.h2>

        <motion.div
          className="flex flex-col items-center gap-4 sm:flex-row sm:gap-5"
          initial={{ opacity: 0, y: 14 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.8, ease, delay: 0.28 }}
        >
          <PrimaryCtaButton href={localePath(locale, `/collections/${product.collectionSlug}`)}>
            {t("home.archive.viewCollection")}
          </PrimaryCtaButton>

          <Link
            href={localePath(locale, "/shop")}
            className="label-mono border-b border-foreground/20 pb-1 text-foreground/60 transition-colors hover:border-couture-red hover:text-couture-red"
          >
            {t("product.continueExploring.backToShop")}
          </Link>
        </motion.div>
      </div>
    </div>
  );
}

/* ─── Root ───────────────────────────────────────────────────────── */
export function ProductDetail({
  product,
  fitVideoSrc,
  reviews,
  isSignedIn = false,
  submitReviewAction,
  relatedProducts = [],
  pairingPartners = [],
}: {
  product: ProductSummary;
  fitVideoSrc?: string;
  reviews?: ProductReviewsData | null;
  isSignedIn?: boolean;
  submitReviewAction?: (
    state: ProductReviewActionState,
    formData: FormData,
  ) => Promise<ProductReviewActionState>;
  relatedProducts?: ProductSummary[];
  pairingPartners?: ProductPairingPartner[];
}) {
  const trackedProduct = useRef<string | null>(null);
  const { locale } = useTranslations();

  useEffect(() => {
    if (trackedProduct.current === product.slug) return;
    trackedProduct.current = product.slug;
    trackCommerceEvent("view_item", {
      ecommerce: {
        value: product.priceAmount,
        currency: product.currency,
        items: [{
          item_id: product.sku || product.slug,
          item_name: product.title,
          item_category: product.categorySlug ?? undefined,
          item_category2: product.collectionSlug,
          item_list_name: product.collectionSlug,
          price: product.priceAmount,
          quantity: 1,
        }],
      },
      metadata: {
        productSlug: product.slug,
        available: product.stockOnHand > 0,
      },
    });
    clarityTag("page_type", "product");
    clarityTag("locale", locale);
    if (product.categorySlug) clarityTag("category", product.categorySlug);
    if (product.collectionSlug) clarityTag("collection", product.collectionSlug);
  }, [locale, product.categorySlug, product.collectionSlug, product.currency, product.priceAmount, product.sku, product.slug, product.stockOnHand, product.title]);

  const purchaseProducts = [
    product,
    ...pairingPartners.map((partner) => partner.product),
  ];

  const body = (
    <main data-component="ProductDetail"
      className="product-detail-experience artifact-shell max-lg:min-h-0 min-h-screen overflow-x-clip bg-background text-foreground"
    >
      <ProductHero product={product} reviews={reviews ?? null} isSignedIn={isSignedIn} />
      <MaterialsSection product={product} />
      <SymbolismSection product={product} />
      <CraftSection product={product} fitVideoSrc={fitVideoSrc} />
      <LookbookSection product={product} />
      <RelatedProductsSection products={relatedProducts} />
      {reviews && submitReviewAction ? (
        <ProductReviews
          productSlug={product.slug}
          locale={locale}
          data={reviews}
          submitAction={submitReviewAction}
        />
      ) : null}
      <ProductFooter product={product} />
    </main>
  );

  return (
    <ProductPurchaseSelectionProvider products={purchaseProducts}>
      {pairingPartners.length > 0 ? (
        <Suspense fallback={body}>
          <ProductPairingSelectionProvider product={product} partners={pairingPartners}>
            {body}
          </ProductPairingSelectionProvider>
        </Suspense>
      ) : (
        body
      )}
    </ProductPurchaseSelectionProvider>
  );
}
