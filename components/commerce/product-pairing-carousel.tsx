"use client";

import Image from "next/image";

import { DisplayHeading } from "@/components/ui";
import { useOptionalProductPairingSelection } from "@/components/commerce/product-pairing-selection";
import { useTranslations } from "@/lib/i18n/context";

/**
 * Its own band between the conditions and the reviews: one swipeable row, seven
 * across on desktop. A single partner is one wide card, beside the title on desktop.
 */
export function ProductPairingCarousel() {
  const pairing = useOptionalProductPairingSelection();
  const { t } = useTranslations();
  if (!pairing || pairing.partners.length === 0) return null;
  const single = pairing.partners.length === 1;

  return (
    <section
      data-component="ProductPairingCarousel"
      aria-label={t("product.pairings.carouselLabel")}
      className={`site-shell pb-8 max-lg:order-2 lg:pb-14 ${single ? "lg:flex lg:items-center lg:gap-16" : ""}`}
    >
      <DisplayHeading
        as="h2"
        text={t("product.pairings.carouselTitle")}
        className={`mb-3 shrink-0 text-[1.7rem] leading-[1.1] lg:text-[2.6rem] ${single ? "lg:mb-0" : "lg:mb-5"}`}
      />
      <ul className="-mx-5 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-1 md:mx-0 md:scroll-px-0 md:px-0 lg:min-w-0 lg:grow">
        {pairing.partners.map((partner) => {
          const selected = pairing.selectedPartner?.product.slug === partner.product.slug;
          const soldOut = !partner.available;
          return (
            <li
              key={partner.pairingId}
              className={single ? "w-full" : "w-36 shrink-0 snap-start lg:w-[calc((100%_-_4.5rem)/7)]"}
            >
              <button
                type="button"
                aria-pressed={selected}
                disabled={soldOut}
                onClick={() => pairing.selectPartner(partner.product.slug)}
                className={`group flex h-full min-h-11 w-full min-w-0 border text-left transition-[border-color,opacity] duration-200 motion-reduce:transition-none ${single ? "items-center" : "flex-col"} ${
                  soldOut
                    ? "cursor-not-allowed border-foreground/10 opacity-45"
                    : selected
                      ? "border-couture-red"
                      : "border-foreground/16 hover:border-foreground/45"
                }`}
              >
                <span className={`relative block aspect-square ${single ? "w-28" : "w-full"} shrink-0 overflow-hidden bg-surface`}>
                  <Image
                    src={partner.product.image}
                    alt={partner.product.title}
                    fill
                    sizes="(max-width: 1024px) 144px, 180px"
                    className="object-cover"
                  />
                </span>
                <span className={`flex min-h-0 min-w-0 flex-1 flex-col bg-background ${single ? "gap-1 px-4 lg:px-7" : "px-2.5 pb-2 pt-1.5"}`}>
                  <span className={`line-clamp-2 text-foreground ${single ? "font-serif text-xl leading-tight lg:text-2xl" : "text-xs font-semibold leading-4"}`}>
                    {partner.product.title}
                  </span>
                  <span className={`mt-auto pt-1 text-foreground/68 ${single ? "text-sm" : "text-xs"}`}>
                    {partner.product.price}
                  </span>
                  {soldOut ? (
                    <span className="mt-0.5 text-[0.65rem] uppercase tracking-[0.12em] text-foreground/68">
                      {t("product.pairings.soldOut")}
                    </span>
                  ) : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
