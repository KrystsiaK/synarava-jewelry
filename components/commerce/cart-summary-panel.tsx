"use client";

import { PrimaryCtaButton } from "@/components/ui";
import { handleBeginCheckoutNavigation } from "@/lib/analytics/begin-checkout-navigation";
import type { CommerceEcommerce } from "@/lib/analytics/commerce";
import { useTranslations } from "@/lib/i18n/context";

type CartSummaryPanelProps = {
  itemCount: number;
  subtotal: string;
  ctaHref?: string;
  ctaLabel?: string;
  ecommerce?: CommerceEcommerce;
  note?: string;
  payments?: string;
};

export function CartSummaryPanel({
  itemCount,
  subtotal,
  ctaHref,
  ctaLabel,
  ecommerce,
  note,
  payments,
}: CartSummaryPanelProps) {
  const { t, plural } = useTranslations();
  return (
    <aside data-component="CartSummaryPanel" className="cart-summary-panel h-fit border border-stroke bg-panel/70 p-4 text-foreground backdrop-blur-md md:p-7">
      <div className="hidden items-start justify-between gap-4 md:flex">
        <p className="font-serif text-[1.65rem] leading-none">{t("cart.summary")}</p>
        <span className="text-xs font-semibold uppercase tracking-[0.16em] text-foreground/50">
          {plural("cart.itemCount", itemCount)}
        </span>
      </div>

      <div className="border-b border-stroke md:mt-7 md:border-t">
        <div className="flex items-end justify-between gap-4 pb-3 md:py-5">
          <span className="text-sm text-foreground/62">{t("cart.subtotal")}</span>
          <span className="font-serif text-[1.75rem] leading-none text-foreground">{subtotal}</span>
        </div>
      </div>

      {ctaHref && ctaLabel ? (
        <PrimaryCtaButton
          href={ctaHref}
          className="mt-4 w-full md:mt-7"
          onClick={(event) => ecommerce && handleBeginCheckoutNavigation(event, ecommerce, {
            source: "cart_summary",
            itemCount,
          })}
        >
          {ctaLabel}
        </PrimaryCtaButton>
      ) : null}

      {note ? <p className="mt-3 max-w-[32rem] text-sm leading-6 text-foreground/80 md:mt-5">{note}</p> : null}
      {payments ? <p className="mt-1 text-sm leading-6 text-foreground/58">{payments}</p> : null}
    </aside>
  );
}
