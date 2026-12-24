"use client";

import { Check, X } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createPortal } from "react-dom";

import { ArtifactButton, ArtifactLink, PrimaryCtaButton } from "@/components/ui";
import { handleBeginCheckoutNavigation } from "@/lib/analytics/begin-checkout-navigation";
import { trackCommerceEvent, type CommerceEcommerce } from "@/lib/analytics/commerce";
import { numericIdFromShopifyGid } from "@/lib/analytics/meta-content-id";
import { useTranslations } from "@/lib/i18n/context";
import { localePath } from "@/lib/i18n/routing";

type CartLinePayload = {
  productSlug: string;
  merchandiseId?: string;
  shopifyProductId?: string | null;
  quantity?: number;
  sku?: string;
  itemName?: string;
  price?: number;
};

type AddToCartButtonProps = {
  productSlug?: string;
  merchandiseId?: string;
  shopifyProductId?: string | null;
  lines?: CartLinePayload[];
  sku?: string;
  itemName?: string;
  value?: number;
  currency?: string;
  disabled?: boolean;
  unavailableLabel?: string;
  label?: string;
  /** Formatted price shown inside the primary button. */
  price?: string;
  variant?: "primary" | "secondary";
};

function commerceShopifyIds(productGid?: string | null, merchandiseId?: string) {
  return {
    shopify_product_id: productGid ? numericIdFromShopifyGid(productGid) ?? undefined : undefined,
    shopify_variant_id: merchandiseId
      ? numericIdFromShopifyGid(merchandiseId) ?? undefined
      : undefined,
  };
}

export function AddToCartButton({
  productSlug,
  merchandiseId,
  shopifyProductId,
  lines,
  sku,
  itemName,
  value,
  currency,
  disabled = false,
  unavailableLabel,
  label,
  price,
  variant = "primary",
}: AddToCartButtonProps) {
  const router = useRouter();
  const { t, plural, locale } = useTranslations();
  const [isPending, setIsPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);
  const [recentCount, setRecentCount] = useState<number | null>(null);
  const [recentEcommerce, setRecentEcommerce] = useState<CommerceEcommerce | null>(null);
  const [recentWarnings, setRecentWarnings] = useState<string[]>([]);

  async function handleAdd() {
    setIsError(false);
    setIsPending(true);

    try {
      const body = lines && lines.length > 0
        ? { lines }
        : { productSlug, merchandiseId, quantity: 1 };
      const response = await fetch("/api/cart/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        count?: number;
        ecommerce?: CommerceEcommerce;
        warnings?: string[];
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        throw new Error(payload.error || t("product.addFailed"));
      }

      // Shopify reports a capped/adjusted quantity (e.g. hit the available stock)
      // as a warning rather than an error — reporting a clean "added" success and
      // a confirmed add_to_cart for the requested quantity would be a false
      // confirmation in that case (REV-09).
      const warnings = payload.warnings ?? [];
      if (warnings.length === 0) {
        const analyticsItems = lines && lines.length > 0
          ? lines.map((line) => ({
              item_id: line.sku || line.merchandiseId || line.productSlug,
              item_name: line.itemName || itemName,
              item_variant: line.merchandiseId,
              price: line.price ?? value,
              quantity: line.quantity ?? 1,
              ...commerceShopifyIds(line.shopifyProductId, line.merchandiseId),
            }))
          : [{
              item_id: sku || merchandiseId || productSlug || "unknown",
              item_name: itemName,
              item_variant: merchandiseId,
              price: value,
              quantity: 1,
              ...commerceShopifyIds(shopifyProductId, merchandiseId),
            }];
        const analyticsValue = analyticsItems.reduce(
          (sum, item) => sum + (Number(item.price) || 0) * (item.quantity || 1),
          0,
        );
        trackCommerceEvent("add_to_cart", {
          ecommerce: {
            value: lines && lines.length > 0 ? analyticsValue : value,
            currency,
            items: analyticsItems,
          },
          metadata: {
            productSlug: productSlug ?? lines?.[0]?.productSlug,
            cartCount: payload.count ?? 0,
            lineCount: analyticsItems.length,
          },
        });
      }

      setRecentCount(payload.count ?? 0);
      setRecentEcommerce(payload.ecommerce ?? null);
      setRecentWarnings(warnings);
      setMessage(t("product.added"));
      // Header badge reads the server layout count — refresh RSC after layout revalidate.
      router.refresh();
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : t("product.addFailed"));
    } finally {
      setIsPending(false);
    }
  }

  const showPanel = Boolean(message);

  function dismissPanel() {
    setMessage(null);
    setRecentCount(null);
    setRecentEcommerce(null);
    setRecentWarnings([]);
  }

  const confirmation = showPanel ? (
    <aside
      className={`cart-confirmation fixed bottom-4 right-4 z-[var(--z-toast)] w-[min(28rem,calc(100vw-2rem))] border bg-[rgba(12,12,14,0.94)] p-5 text-[#f3efe9] shadow-[0_8px_24px_rgba(0,0,0,0.34)] backdrop-blur-xl ${
        isError ? "border-[#ff75875c]" : "border-white/15"
      }`}
      aria-live="polite"
      aria-atomic="true"
      data-tone={isError ? "error" : "success"}
    >
      <button
        type="button"
        onClick={dismissPanel}
        className="absolute right-2 top-2 flex size-11 items-center justify-center text-white/58 transition-colors hover:text-white"
        aria-label={t("product.closeConfirmation")}
      >
        <X className="size-4" aria-hidden="true" />
      </button>

      {isError ? (
        <div className="pr-10">
          <p className="font-serif text-xl text-white">{t("product.addFailedTitle")}</p>
          <p className="mt-2 text-sm leading-6 text-white/68">
            <span>{message}</span>
            <span> {t("product.tryAgain")}</span>
          </p>
        </div>
      ) : (
        <>
          <div className="flex items-start gap-3 pr-10">
            <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center border border-emerald-400/45 text-emerald-300">
              <Check className="size-4" strokeWidth={1.8} aria-hidden="true" />
            </span>
            <div>
              <p className="font-serif text-[1.45rem] leading-none text-white">{t("product.addedTitle")}</p>
              {recentWarnings.length > 0 ? (
                <p className="mt-2 text-sm text-white/72">{recentWarnings.join(" ")}</p>
              ) : recentCount !== null ? (
                <p className="mt-2 text-sm text-white/58">
                  {plural("product.cartCount", recentCount)}
                </p>
              ) : null}
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <ArtifactLink href={localePath(locale, "/cart")} variant="secondary" size="md" className="flex-1 border-white/24 text-white hover:border-white hover:text-white">
              {t("product.viewCart")}
            </ArtifactLink>
            <PrimaryCtaButton
              href={localePath(locale, "/checkout")}
              className="w-full flex-1"
              onClick={(event) => recentEcommerce && handleBeginCheckoutNavigation(
                event,
                recentEcommerce,
                {
                  source: "add_to_cart_confirmation",
                  cartCount: recentCount,
                },
              )}
            >
              {t("product.checkout")}
            </PrimaryCtaButton>
          </div>
        </>
      )}
    </aside>
  ) : null;

  const buttonLabel = disabled
    ? (unavailableLabel ?? t("product.currentlyUnavailable"))
    : isPending
      ? t("product.adding")
      : (label ?? t("product.add"));

  return (
    <div data-component="AddToCartButton" className="relative">
      {variant === "secondary" ? (
        <ArtifactButton
          type="button"
          variant="secondary"
          size="md"
          className="min-h-11"
          onClick={() => {
            if (!isPending && !disabled) void handleAdd();
          }}
          disabled={isPending || disabled}
        >
          {buttonLabel}
        </ArtifactButton>
      ) : (
        <PrimaryCtaButton
          type="button"
          onClick={handleAdd}
          disabled={isPending || disabled}
          trailing={price}
        >
          {buttonLabel}
        </PrimaryCtaButton>
      )}

      {confirmation && typeof document !== "undefined"
        ? createPortal(confirmation, document.body)
        : null}
    </div>
  );
}
