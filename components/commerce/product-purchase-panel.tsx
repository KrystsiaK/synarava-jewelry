"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { AddToCartButton } from "@/components/commerce/add-to-cart-button";
import { ProductPairingCarousel } from "@/components/commerce/product-pairing-carousel";
import { useOptionalProductPairingSelection } from "@/components/commerce/product-pairing-selection";
import { useProductVariantSelection } from "@/components/commerce/use-product-variant-selection";
import { ArtifactButton } from "@/components/ui";
import { purchaseStockSignal } from "@/lib/commerce/purchase-availability";
import type { ProductSummary } from "@/lib/content/catalog";
import { useTranslations } from "@/lib/i18n/context";
import { formatCurrency } from "@/lib/i18n/format";
import { localePath } from "@/lib/i18n/routing";
import { discountPercent } from "@/lib/shopify/money";

type ProductPurchasePanelProps = {
  product: ProductSummary;
  compact?: boolean;
  /** Tighter hero panel below gallery on <lg without changing desktop chrome. */
  mobileBelowGallery?: boolean;
};

const MOBILE_PANEL_LAYOUT_CLASS =
  "max-lg:space-y-4 max-lg:border-0 max-lg:py-2 max-lg:[&_.mb-4]:mb-3 max-lg:[&_.space-y-5]:space-y-4";

function OptionButtons({
  product,
  selection,
  purchasableVariants,
  chooseOption,
}: {
  product: ProductSummary;
  selection: Record<string, string>;
  purchasableVariants: ProductSummary["variantDetails"];
  chooseOption: (name: string, value: string) => void;
}) {
  return (
    <>
      {product.options.map((option) => (
        <fieldset key={option.name} className="space-y-2.5">
          <legend className="label-caps text-[0.64rem] text-foreground/60">
            {option.name}
          </legend>
          <div className="flex flex-wrap gap-2">
            {option.values.map((value) => {
              const compatible = purchasableVariants.some(
                (variant) => variant.available && variant.selectedOptions.some(
                  (selectedOption) => selectedOption.name === option.name && selectedOption.value === value,
                ),
              );
              const selected = selection[option.name] === value;

              return (
                <ArtifactButton
                  key={value}
                  type="button"
                  variant="choice"
                  size="sm"
                  onClick={() => chooseOption(option.name, value)}
                  disabled={!compatible}
                  aria-pressed={selected}
                  className="min-h-11 min-w-11 px-4 text-sm normal-case tracking-normal"
                  data-selected={selected}
                >
                  {value}
                </ArtifactButton>
              );
            })}
          </div>
        </fieldset>
      ))}
    </>
  );
}

function stockLabel(
  signal: ReturnType<typeof purchaseStockSignal>,
  t: ReturnType<typeof useTranslations>["t"],
  plural: ReturnType<typeof useTranslations>["plural"],
) {
  switch (signal.labelKind) {
    case "in_stock_count":
      return plural("product.stock", signal.stockOnHand);
    case "available":
      return t("product.availableWithoutCount");
    case "out_of_stock":
      return t("product.outOfStock");
    case "shopify_unavailable":
      return t("product.shopifyUnavailable");
    case "select_option":
      return t("product.selectOption");
  }
}

function unavailableCtaLabel(
  signal: ReturnType<typeof purchaseStockSignal>,
  t: ReturnType<typeof useTranslations>["t"],
) {
  if (signal.labelKind === "shopify_unavailable") return t("product.shopifyUnavailable");
  if (signal.labelKind === "select_option") return t("product.selectOption");
  return t("product.outOfStock");
}

function StockStatusRow({
  signal,
  restockNotice,
}: {
  signal: ReturnType<typeof purchaseStockSignal>;
  restockNotice: string;
}) {
  const { t, plural } = useTranslations();
  const dotClass = signal.showInStockDot
    ? "bg-emerald-600"
    : signal.canPurchase
      ? "bg-foreground/35"
      : "bg-couture-red";

  return (
    <div className="space-y-1">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.13em] text-foreground/62">
        <span className={`h-2 w-2 rounded-full ${dotClass}`} aria-hidden="true" />
        {stockLabel(signal, t, plural)}
      </p>
      {restockNotice ? (
        <p className="text-xs font-semibold uppercase tracking-[0.13em] text-foreground/62">
          {restockNotice}
        </p>
      ) : null}
    </div>
  );
}

function PriceBlock({
  product,
  selectedVariant,
  compact = false,
}: {
  product: ProductSummary;
  selectedVariant: ProductSummary["variantDetails"][number] | null;
  compact?: boolean;
}) {
  const price = selectedVariant ? selectedVariant.price : product.price;
  const compareAtPrice = selectedVariant ? selectedVariant.compareAtPrice : product.compareAtPrice;
  const discount = discountPercent(
    selectedVariant ? selectedVariant.priceAmount : product.priceAmount,
    selectedVariant ? selectedVariant.compareAtAmount : product.compareAtAmount,
  );

  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1" aria-live="polite">
      <p
        className={`font-serif text-foreground ${
          compact ? "text-xl md:text-2xl" : "text-2xl md:text-3xl"
        }`}
      >
        {price}
      </p>
      {compareAtPrice && compareAtPrice !== price ? (
        <p className="text-sm text-foreground/48 line-through">{compareAtPrice}</p>
      ) : null}
      {discount != null ? (
        <span className="bg-couture-red px-2 py-0.5 font-sans text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-white">
          −{discount}%
        </span>
      ) : null}
    </div>
  );
}

function KitSummaryLine({
  product,
  state,
  emphasize = false,
}: {
  product: ProductSummary;
  state: ReturnType<typeof useProductVariantSelection>;
  emphasize?: boolean;
}) {
  const { t, plural, locale } = useTranslations();
  const price = state.selectedVariant ? state.selectedVariant.price : product.price;
  const signal = purchaseStockSignal({
    selectedVariant: state.selectedVariant,
    purchasableVariantCount: state.purchasableVariants.length,
  });

  return (
    <p
      data-product-slug={product.slug}
      className="flex items-baseline justify-between gap-4 text-xs leading-5 text-foreground/78 md:text-sm md:leading-6"
    >
      <span className="min-w-0">
        <Link
          href={localePath(locale, `/products/${product.slug}`)}
          className={`font-medium underline-offset-4 hover:underline ${
            emphasize ? "text-couture-red hover:text-couture-red" : "text-foreground hover:text-couture-red"
          }`}
        >
          {product.title}
        </Link>
        <span className="text-foreground/40"> · </span>
        <span>{stockLabel(signal, t, plural)}</span>
      </span>
      <span className="shrink-0 tabular-nums text-foreground">{price}</span>
    </p>
  );
}

function StandalonePurchase({
  product,
  compact,
  mobileBelowGallery,
  showPairings,
}: {
  product: ProductSummary;
  compact: boolean;
  mobileBelowGallery: boolean;
  showPairings: boolean;
}) {
  const { t } = useTranslations();
  const {
    purchasableVariants,
    selection,
    selectedVariant,
    chooseOption,
  } = useProductVariantSelection(product);

  const signal = purchaseStockSignal({
    selectedVariant,
    purchasableVariantCount: purchasableVariants.length,
  });
  const restockNotice =
    selectedVariant && !selectedVariant.available
      ? t("product.restockNotice").trim()
      : "";

  const layoutClass =
    compact
      ? "space-y-4"
      : mobileBelowGallery
        ? `border-y border-foreground/14 py-5 md:py-6 ${MOBILE_PANEL_LAYOUT_CLASS}`
        : "border-y border-foreground/14 py-5 md:py-6";

  return (
    <div
      data-component="ProductPurchasePanel"
      className={layoutClass}
    >
      <div className={compact ? "mb-3 space-y-3" : "mb-4 space-y-3"}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <PriceBlock product={product} selectedVariant={selectedVariant ?? null} />
          <StockStatusRow signal={signal} restockNotice={restockNotice} />
        </div>
        {showPairings ? <ProductPairingCarousel /> : null}
      </div>

      <div className={compact ? "space-y-4" : "space-y-5"}>
        <OptionButtons
          product={product}
          selection={selection}
          purchasableVariants={purchasableVariants}
          chooseOption={chooseOption}
        />

        <div
          data-slot="primary-purchase-cta"
          className="flex flex-wrap items-center gap-x-6 gap-y-3"
        >
          <AddToCartButton
            productSlug={product.slug}
            merchandiseId={selectedVariant?.merchandiseId ?? undefined}
            sku={selectedVariant?.sku || product.sku}
            itemName={product.title}
            value={selectedVariant ? selectedVariant.priceAmount : product.priceAmount}
            currency={product.currency}
            disabled={!signal.canPurchase}
            unavailableLabel={unavailableCtaLabel(signal, t)}
          />
        </div>
      </div>
    </div>
  );
}

function KitPurchase({
  product,
  partnerProduct,
  compact,
  mobileBelowGallery,
}: {
  product: ProductSummary;
  partnerProduct: ProductSummary;
  compact: boolean;
  mobileBelowGallery: boolean;
}) {
  const { t, locale } = useTranslations();
  const primary = useProductVariantSelection(product);
  const secondary = useProductVariantSelection(partnerProduct);

  const primarySignal = purchaseStockSignal({
    selectedVariant: primary.selectedVariant,
    purchasableVariantCount: primary.purchasableVariants.length,
  });
  const secondarySignal = purchaseStockSignal({
    selectedVariant: secondary.selectedVariant,
    purchasableVariantCount: secondary.purchasableVariants.length,
  });
  const kitAvailable = primarySignal.canPurchase && secondarySignal.canPurchase;
  const primaryPrice = primary.selectedVariant?.priceAmount ?? product.priceAmount;
  const secondaryPrice = secondary.selectedVariant?.priceAmount ?? partnerProduct.priceAmount;
  const kitTotal = primaryPrice + secondaryPrice;

  const unavailableTitles = [
    !primarySignal.canPurchase ? product.title : null,
    !secondarySignal.canPurchase ? partnerProduct.title : null,
  ].filter(Boolean) as string[];

  const primaryRestock =
    primary.selectedVariant && !primary.selectedVariant.available
      ? t("product.restockNotice").trim()
      : "";

  const layoutClass =
    compact
      ? "space-y-3"
      : mobileBelowGallery
        ? `border-y border-foreground/14 py-2 md:py-2.5 ${MOBILE_PANEL_LAYOUT_CLASS}`
        : "border-y border-foreground/14 py-2 md:py-2.5";

  return (
    <div
      data-component="ProductPurchasePanel"
      data-pairing="kit"
      className={layoutClass}
    >
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <PriceBlock
            product={product}
            selectedVariant={primary.selectedVariant ?? null}
            compact
          />
          <StockStatusRow signal={primarySignal} restockNotice={primaryRestock} />
        </div>
        <ProductPairingCarousel />
      </div>

      <div className="space-y-1.5 border-t border-foreground/14 pt-2">
        <KitSummaryLine product={product} state={primary} />
        <KitSummaryLine product={partnerProduct} state={secondary} emphasize />

        {product.options.length > 0 || partnerProduct.options.length > 0 ? (
          <div className="space-y-4 pt-1">
            <OptionButtons
              product={product}
              selection={primary.selection}
              purchasableVariants={primary.purchasableVariants}
              chooseOption={primary.chooseOption}
            />
            <OptionButtons
              product={partnerProduct}
              selection={secondary.selection}
              purchasableVariants={secondary.purchasableVariants}
              chooseOption={secondary.chooseOption}
            />
          </div>
        ) : null}

        {unavailableTitles.length > 0 ? (
          <ul className="space-y-1 text-xs font-semibold uppercase tracking-[0.13em] text-couture-red">
            {unavailableTitles.map((title) => (
              <li key={title}>
                {t("product.pairings.kitUnavailableNotice", { title })}
              </li>
            ))}
          </ul>
        ) : null}

        <p className="flex items-baseline justify-between gap-4 font-serif text-lg text-foreground md:text-xl">
          <span>{t("product.pairings.kitTotalLabel")}</span>
          <span className="tabular-nums">
            {formatCurrency(kitTotal, product.currency, locale)}
          </span>
        </p>

        <div
          data-slot="primary-purchase-cta"
          data-kit-ctas="stacked"
          className="grid grid-cols-1 gap-1 [&_[data-component=AddToCartButton]]:block [&_a]:w-full [&_button]:w-full [&_button]:!h-12 [&_button]:!min-h-12"
        >
          <AddToCartButton
            lines={[
              {
                productSlug: product.slug,
                merchandiseId: primary.selectedVariant?.merchandiseId ?? undefined,
                sku: primary.selectedVariant?.sku || product.sku,
                itemName: product.title,
                price: primaryPrice,
              },
              {
                productSlug: partnerProduct.slug,
                merchandiseId: secondary.selectedVariant?.merchandiseId ?? undefined,
                sku: secondary.selectedVariant?.sku || partnerProduct.sku,
                itemName: partnerProduct.title,
                price: secondaryPrice,
              },
            ]}
            value={kitTotal}
            currency={product.currency}
            disabled={!kitAvailable}
            label={t("product.pairings.addKit")}
            unavailableLabel={t("product.outOfStock")}
          />
          <AddToCartButton
            productSlug={product.slug}
            merchandiseId={primary.selectedVariant?.merchandiseId ?? undefined}
            sku={primary.selectedVariant?.sku || product.sku}
            itemName={product.title}
            value={primaryPrice}
            currency={product.currency}
            disabled={!primarySignal.canPurchase}
            label={t("product.pairings.addCurrentOnly", { title: product.title })}
            variant="secondary"
            unavailableLabel={unavailableCtaLabel(primarySignal, t)}
          />
        </div>
      </div>
    </div>
  );
}

/** Hero + compact panels share partner selection via ProductPairingSelectionProvider. */
export function ProductPurchasePanel({
  product,
  compact = false,
  mobileBelowGallery = false,
}: ProductPurchasePanelProps) {
  const pairing = useOptionalProductPairingSelection();
  const showPairings = (pairing?.partners.length ?? 0) > 0;

  if (pairing?.selectedPartner) {
    return (
      <KitPurchase
        product={product}
        partnerProduct={pairing.selectedPartner.product}
        compact={compact}
        mobileBelowGallery={mobileBelowGallery}
      />
    );
  }
  return (
    <StandalonePurchase
      product={product}
      compact={compact}
      mobileBelowGallery={mobileBelowGallery}
      showPairings={showPairings}
    />
  );
}

function triggerPrimaryPurchaseCta() {
  const panel = document.querySelector('[data-slot="primary-purchase-panel"]');
  const button = panel?.querySelector<HTMLButtonElement>(
    '[data-slot="primary-purchase-cta"] button:not([disabled])',
  );
  button?.click();
}

/** Mirrors in-panel price + delegates to the single AddToCart control when off-screen. */
export function MobilePurchaseStickyBar() {
  const { t } = useTranslations();
  const [visible, setVisible] = useState(false);
  const [bannerOpen, setBannerOpen] = useState(false);
  const [mirror, setMirror] = useState({ price: "", label: t("cart.addToCart"), disabled: true });

  useEffect(() => {
    function syncBanner() {
      setBannerOpen(Boolean(document.querySelector('[data-slot="privacy-consent-banner"]')));
    }
    syncBanner();
    const bannerObserver = new MutationObserver(syncBanner);
    bannerObserver.observe(document.body, { childList: true, subtree: true });
    return () => bannerObserver.disconnect();
  }, []);

  useEffect(() => {
    const target = document.querySelector('[data-slot="primary-purchase-cta"]');
    if (!target) return;

    const mobileQuery = window.matchMedia("(max-width: 1023px)");

    function syncMirror() {
      const panel = document.querySelector('[data-slot="primary-purchase-panel"]');
      const priceNode = panel?.querySelector('[data-component="ProductPurchasePanel"] .font-serif');
      const button = target.querySelector<HTMLButtonElement>("button");
      setMirror({
        price: priceNode?.textContent?.trim() ?? "",
        label: button?.textContent?.trim() || t("cart.addToCart"),
        disabled: button?.disabled ?? true,
      });
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!mobileQuery.matches) {
          setVisible(false);
          return;
        }
        syncMirror();
        setVisible(!entry.isIntersecting);
      },
      { threshold: 0, rootMargin: "0px 0px -4px 0px" },
    );
    observer.observe(target);

    const onMqChange = () => {
      if (!mobileQuery.matches) setVisible(false);
    };
    mobileQuery.addEventListener("change", onMqChange);

    const mirrorObserver = new MutationObserver(syncMirror);
    mirrorObserver.observe(target, { childList: true, subtree: true, attributes: true });

    return () => {
      observer.disconnect();
      mirrorObserver.disconnect();
      mobileQuery.removeEventListener("change", onMqChange);
    };
  }, [t]);

  if (!visible || bannerOpen) return null;

  return (
    <div
      data-slot="mobile-purchase-sticky"
      className="fixed inset-x-0 bottom-0 z-[60] flex justify-center border-t border-foreground/14 bg-background/95 px-4 pb-3 pt-3 shadow-[0_-8px_24px_rgba(0,0,0,0.08)] backdrop-blur-md lg:hidden"
    >
      <div className="flex w-full max-w-lg items-center gap-3">
        {mirror.price ? (
          <p className="min-w-0 flex-1 font-serif text-lg leading-none text-foreground">{mirror.price}</p>
        ) : (
          <span className="min-w-0 flex-1" />
        )}
        <ArtifactButton
          type="button"
          size="sm"
          className="min-h-11 shrink-0 px-5"
          disabled={mirror.disabled}
          onClick={triggerPrimaryPurchaseCta}
        >
          {mirror.label}
        </ArtifactButton>
      </div>
    </div>
  );
}
