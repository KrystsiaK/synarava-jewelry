"use client";

import type { ReactNode } from "react";

import type { FreeShippingMoney } from "@/lib/content/announcement-bar-fields";
import type { ProductSummary } from "@/lib/content/catalog";
import { useTranslations } from "@/lib/i18n/context";
import { formatShopifyMoneyByLocale } from "@/lib/shopify/money";

/** Below this the Shopify minimum is only a technical one: every order ships free. */
const ANY_ORDER_MAX = 1;

/** Steel grades and gold karat, read from the product's own characteristics. */
export function steelFacts(characteristics: ProductSummary["characteristics"]) {
  const text = (key: string) =>
    characteristics.find((item) => item.key === key)?.textValue ?? "";
  const grades = `${text("metal")} ${text("material")}`.match(/\b3(?:04|16)L?\b/g);
  // Latin K or Cyrillic К: the plating text may be a translated overlay.
  const karat = text("plating").match(/(\d{2})\s*[KК]/i)?.[1];
  return {
    grade: grades ? [...new Set(grades)].join("/") : null,
    karat: karat ? `${karat}K` : null,
  };
}

function Fact({ icon, title, detail }: { icon: ReactNode; title: string; detail: string | null }) {
  return (
    <li className="min-w-0 text-center leading-[1.3] lg:text-left">
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="mx-auto mb-1 size-[1.375rem] text-couture-red lg:-ml-0.5 lg:mb-2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {icon}
      </svg>
      <span className="block text-[0.8rem] font-semibold lg:text-sm">{title}</span>
      {detail ? (
        <span className="block text-xs text-foreground/68 lg:text-[0.8rem]">{detail}</span>
      ) : null}
    </li>
  );
}

/** Purchase conditions under the add-to-cart button. Only facts we can back up. */
export function ProductTrust({
  product,
  freeShippingMinimum,
}: {
  product: ProductSummary;
  /** Shopify free-shipping minimum for Portugal; null hides the shipping fact. */
  freeShippingMinimum: FreeShippingMoney | null;
}) {
  const { t, locale } = useTranslations();
  const { grade, karat } = steelFacts(product.characteristics);

  return (
    <ul
      data-component="ProductTrust"
      className="grid auto-cols-fr grid-flow-col gap-x-2 lg:grid-flow-row lg:grid-cols-3 lg:gap-x-4 lg:pt-2"
    >
      {freeShippingMinimum ? (
        <Fact
          icon={
            <>
              <path d="M5 18H2V6h12v12H9M14 10h4l4 4v4h-2.500M15.500 18H14" />
              <circle cx="7" cy="18" r="2" />
              <circle cx="17.500" cy="18" r="2" />
            </>
          }
          title={t("product.trust.freeShipping")}
          detail={
            Number(freeShippingMinimum.amount) < ANY_ORDER_MAX
              ? t("product.trust.portugal")
              : t("product.trust.portugalFrom", {
                  amount: formatShopifyMoneyByLocale(
                    freeShippingMinimum.amount,
                    freeShippingMinimum.currencyCode,
                    locale,
                  ),
                })
          }
        />
      ) : null}
      <Fact
        icon={<path d="M4 9h16v11H4zM4 9l2.500-5h11L20 9M15.500 14.500h-7M11 12l-2.500 2.500L11 17" />}
        title={t("product.returns")}
        detail={t("product.trust.returnDays")}
      />
      {grade ? (
        <Fact
          icon={<path d="M2 19 4.500 11h10L17 19zM4.500 11 9 6h8.500l-3 5M17.500 6 22 14l-5 5" />}
          title={t("product.trust.steel", { grade })}
          detail={karat ? t("product.trust.goldPlated", { karat }) : null}
        />
      ) : null}
    </ul>
  );
}
