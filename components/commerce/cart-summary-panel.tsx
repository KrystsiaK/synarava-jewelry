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
};

/** The same badges the Shopify checkout shows (public/payments). */
const PAYMENT_LOGOS = [
  ["mbway", "MB WAY"],
  ["multibanco", "Multibanco"],
  ["apple-pay", "Apple Pay"],
  ["google-pay", "Google Pay"],
  ["visa", "Visa"],
  ["mastercard", "Mastercard"],
  ["paypal", "PayPal"],
  ["klarna", "Klarna"],
] as const;

export function CartSummaryPanel({
  itemCount,
  subtotal,
  ctaHref,
  ctaLabel,
  ecommerce,
  note,
}: CartSummaryPanelProps) {
  const { t, plural } = useTranslations();
  return (
    <aside data-component="CartSummaryPanel" className="cart-summary-panel h-fit border border-stroke bg-panel/70 text-foreground backdrop-blur-md max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-40 max-md:border-x-0 max-md:border-b-0 max-md:bg-background max-md:px-4 max-md:pt-3 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))] md:p-7">
      <div className="hidden items-start justify-between gap-4 md:flex">
        <p className="font-serif text-[1.65rem] leading-none">{t("cart.summary")}</p>
        <span className="text-xs font-semibold uppercase tracking-[0.16em] text-foreground/50">
          {plural("cart.itemCount", itemCount)}
        </span>
      </div>

      <div className="border-stroke md:mt-7 md:border-y">
        <div className="flex items-end justify-between gap-4 md:py-5">
          <span className="text-sm text-foreground/62">{t("cart.subtotal")}</span>
          <span className="font-serif text-[1.75rem] leading-none text-foreground">{subtotal}</span>
        </div>
      </div>

      {ctaHref && ctaLabel ? (
        <PrimaryCtaButton
          href={ctaHref}
          className="mt-2 w-full md:mt-7"
          onClick={(event) => ecommerce && handleBeginCheckoutNavigation(event, ecommerce, {
            source: "cart_summary",
            itemCount,
          })}
        >
          {ctaLabel}
        </PrimaryCtaButton>
      ) : null}

      {note ? <p className="mt-2 max-w-[32rem] text-xs leading-5 text-foreground/80 md:mt-5 md:text-sm md:leading-6">{note}</p> : null}
      <ul className="mt-1.5 flex flex-wrap gap-1.5 md:mt-3">
        {PAYMENT_LOGOS.map(([file, name]) => (
          <li key={file} className="flex h-6 w-[2.375rem] items-center justify-center overflow-hidden rounded-[3px] bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element -- static SVG badge, nothing to optimise */}
            <img src={`/payments/${file}.svg`} alt={name} width={38} height={24} className="max-h-full w-full object-contain" />
          </li>
        ))}
      </ul>
    </aside>
  );
}
