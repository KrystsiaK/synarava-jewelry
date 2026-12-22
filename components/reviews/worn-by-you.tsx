"use client";

import Image from "next/image";
import Link from "next/link";

import { useTranslations } from "@/lib/i18n/context";
import { localePath } from "@/lib/i18n/routing";
import { WORN_BY_YOU_MIN_REVIEWS, type WornByYouReview } from "@/lib/reviews/worn-by-you";

/** "Index of letters": published reviews as a numbered text list, no tiles. */
export function WornByYou({
  reviews,
}: {
  reviews: WornByYouReview[] | null | undefined;
}) {
  const { t, locale } = useTranslations();

  if (!reviews || reviews.length < WORN_BY_YOU_MIN_REVIEWS) {
    return null;
  }

  return (
    <section
      data-component="WornByYou"
      aria-labelledby="worn-by-you-title"
      className="relative z-20 bg-[#F7F7F5] px-[6vw] py-20 text-[#171513] md:py-28"
    >
      <div className="mx-auto max-w-[1180px]">
        <p className="font-sans text-[0.62rem] font-bold uppercase tracking-[0.28em] text-[#a6192e]">
          {t("wornByYou.eyebrow")}
        </p>
        <h2
          id="worn-by-you-title"
          className="mt-5 max-w-[780px] text-balance font-serif text-[clamp(2.6rem,5.4vw,4.9rem)] leading-[0.95] tracking-[-0.02em]"
        >
          {t("wornByYou.title")} <em className="text-[#a6192e]">{t("wornByYou.titleAccent")}</em>
        </h2>

        <ol className="mt-12 border-t border-[#171513] md:mt-16">
          {reviews.map((review, index) => (
            <li key={review.id} className="border-b border-[#d8d8d4]">
              <Link
                href={localePath(locale, `/products/${review.product.slug}`)}
                className="group relative grid grid-cols-[40px_minmax(0,1fr)] items-baseline gap-x-3.5 gap-y-2 py-7 outline-offset-4 md:grid-cols-[72px_minmax(0,1fr)_220px_120px] md:gap-x-7"
              >
                <span className="font-sans text-[15px] tabular-nums text-[#625f5a]">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0">
                  <q className="line-clamp-3 font-serif text-[clamp(1.375rem,2.4vw,2rem)] leading-[1.2] transition-colors duration-150 group-hover:text-[#a6192e]">
                    {review.quote}
                  </q>
                  {review.authorFirstName ? (
                    <span className="mt-2.5 block font-sans text-[13px] tracking-[0.04em] text-[#625f5a]">
                      {review.authorFirstName}
                    </span>
                  ) : null}
                </span>
                <span className="col-start-2 font-sans text-[11px] font-semibold uppercase leading-[1.4] tracking-[0.14em] md:col-start-auto">
                  {review.product.title}
                </span>
                <span
                  role="img"
                  aria-label={t("wornByYou.rating", { rating: review.rating })}
                  className="col-start-2 text-sm tracking-[0.1em] text-[#a6192e] md:col-start-auto md:text-right"
                >
                  {"★".repeat(review.rating)}
                </span>
                {review.product.image ? (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute right-[380px] top-1/2 z-10 hidden aspect-[4/5] w-[160px] -translate-y-1/2 scale-95 opacity-0 transition duration-200 group-hover:scale-100 group-hover:opacity-100 group-focus-visible:scale-100 group-focus-visible:opacity-100 motion-reduce:transition-none lg:block"
                  >
                    <Image src={review.product.image} alt="" fill sizes="160px" className="object-cover" />
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
        </ol>

        <div className="mt-8 flex flex-wrap justify-between gap-4 font-sans text-sm text-[#625f5a]">
          <span>{t("wornByYou.moderation")}</span>
          <Link href={localePath(locale, "/shop")} className="text-[#171513] underline underline-offset-[6px]">
            {t("wornByYou.shop")}
          </Link>
        </div>
      </div>
    </section>
  );
}
