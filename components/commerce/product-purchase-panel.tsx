"use client";

import type { ReactNode } from "react";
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
  /** Purchase conditions, rendered right under the add-to-cart button. */
  children?: ReactNode;
};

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

type StockSignal = ReturnType<typeof purchaseStockSignal>;

/** Why a line cannot be bought. Purchasable lines have no stock label. */
function unavailableLabel(signal: StockSignal, t: ReturnType<typeof useTranslations>["t"]) {
  if (signal.labelKind === "shopify_unavailable") return t("product.shopifyUnavailable");
  if (signal.labelKind === "select_option") return t("product.selectOption");
  return t("product.outOfStock");
}

function UnavailableNotice({ signal }: { signal: StockSignal }) {
  const { t } = useTranslations();
  if (signal.canPurchase) return null;
  const restockNotice =
    signal.labelKind === "out_of_stock" ? t("product.restockNotice").trim() : "";

  return (
    <div className="space-y-1 text-xs font-semibold uppercase tracking-[0.13em] text-foreground/62">
      <p className="flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-couture-red" aria-hidden="true" />
        {unavailableLabel(signal, t)}
      </p>
      {restockNotice ? <p>{restockNotice}</p> : null}
    </div>
  );
}

/** Old price and discount of the selected variant; the current price sits in the button. */
function SaleLine({ line }: { line: ProductSummary | ProductSummary["variantDetails"][number] }) {
  const discount = discountPercent(line.priceAmount, line.compareAtAmount);
  if (discount == null) return null;

  return (
    <p className="flex items-center gap-3 text-sm">
      <s className="text-foreground/60">{line.compareAtPrice}</s>
      <span className="bg-couture-red px-2 py-0.5 text-[0.68rem] font-semibold tracking-[0.1em] text-white">
        −{discount}%
      </span>
    </p>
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
  const { t, locale } = useTranslations();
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
        {signal.canPurchase ? null : (
          <span className="text-couture-red"> · {unavailableLabel(signal, t)}</span>
        )}
      </span>
      <span className="shrink-0 tabular-nums text-foreground">{price}</span>
    </p>
  );
}

/** Pairings sit above the button on desktop, below the conditions on phones (first screen). */
function PairingSlot() {
  return (
    <div className="order-last empty:hidden lg:order-first">
      <ProductPairingCarousel />
    </div>
  );
}

const PANEL_CLASS = "flex flex-col gap-3.5 lg:gap-4";

function StandalonePurchase({ product, children }: ProductPurchasePanelProps) {
  const { t } = useTranslations();
  const { purchasableVariants, selection, selectedVariant, chooseOption } =
    useProductVariantSelection(product);
  const signal = purchaseStockSignal({
    selectedVariant,
    purchasableVariantCount: purchasableVariants.length,
  });
  const line = selectedVariant ?? product;

  return (
    <div data-component="ProductPurchasePanel" className={PANEL_CLASS}>
      <PairingSlot />
      <OptionButtons
        product={product}
        selection={selection}
        purchasableVariants={purchasableVariants}
        chooseOption={chooseOption}
      />
      <UnavailableNotice signal={signal} />
      <SaleLine line={line} />
      <AddToCartButton
        productSlug={product.slug}
        merchandiseId={selectedVariant?.merchandiseId ?? undefined}
        shopifyProductId={product.shopifyProductId}
        sku={selectedVariant?.sku || product.sku}
        itemName={product.title}
        value={line.priceAmount}
        price={line.price}
        currency={product.currency}
        disabled={!signal.canPurchase}
        unavailableLabel={unavailableLabel(signal, t)}
      />
      {children}
    </div>
  );
}

function KitPurchase({
  product,
  partnerProduct,
  children,
}: ProductPurchasePanelProps & { partnerProduct: ProductSummary }) {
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
  const primaryPrice = primary.selectedVariant?.priceAmount ?? product.priceAmount;
  const secondaryPrice = secondary.selectedVariant?.priceAmount ?? partnerProduct.priceAmount;
  const kitTotal = primaryPrice + secondaryPrice;

  return (
    <div
      data-component="ProductPurchasePanel"
      data-pairing="kit"
      className="flex flex-col gap-2.5"
    >
      <PairingSlot />
      <UnavailableNotice signal={primarySignal} />
      <SaleLine line={primary.selectedVariant ?? product} />

      <div className="space-y-1.5">
        <KitSummaryLine product={product} state={primary} />
        <KitSummaryLine product={partnerProduct} state={secondary} emphasize />
      </div>

      {product.options.length > 0 || partnerProduct.options.length > 0 ? (
        <div className="space-y-4">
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

      <div data-kit-ctas="stacked" className="grid gap-1.5 [&_button]:w-full">
        <AddToCartButton
          lines={[
            {
              productSlug: product.slug,
              merchandiseId: primary.selectedVariant?.merchandiseId ?? undefined,
              shopifyProductId: product.shopifyProductId,
              sku: primary.selectedVariant?.sku || product.sku,
              itemName: product.title,
              price: primaryPrice,
            },
            {
              productSlug: partnerProduct.slug,
              merchandiseId: secondary.selectedVariant?.merchandiseId ?? undefined,
              shopifyProductId: partnerProduct.shopifyProductId,
              sku: secondary.selectedVariant?.sku || partnerProduct.sku,
              itemName: partnerProduct.title,
              price: secondaryPrice,
            },
          ]}
          value={kitTotal}
          price={formatCurrency(kitTotal, product.currency, locale)}
          currency={product.currency}
          disabled={!primarySignal.canPurchase || !secondarySignal.canPurchase}
          label={t("product.pairings.addKit")}
          unavailableLabel={t("product.outOfStock")}
        />
        <AddToCartButton
          productSlug={product.slug}
          merchandiseId={primary.selectedVariant?.merchandiseId ?? undefined}
          shopifyProductId={product.shopifyProductId}
          sku={primary.selectedVariant?.sku || product.sku}
          itemName={product.title}
          value={primaryPrice}
          currency={product.currency}
          disabled={!primarySignal.canPurchase}
          label={t("product.pairings.addCurrentOnly", { title: product.title })}
          variant="secondary"
          unavailableLabel={unavailableLabel(primarySignal, t)}
        />
      </div>
      {children}
    </div>
  );
}

/** Partner selection is shared via ProductPairingSelectionProvider. */
export function ProductPurchasePanel(props: ProductPurchasePanelProps) {
  const partner = useOptionalProductPairingSelection()?.selectedPartner;
  return partner ? (
    <KitPurchase {...props} partnerProduct={partner.product} />
  ) : (
    <StandalonePurchase {...props} />
  );
}
