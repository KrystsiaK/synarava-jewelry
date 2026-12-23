"use client";

import Image from "next/image";
import Link from "next/link";

import { useTranslations } from "@/lib/i18n/context";
import { localePath } from "@/lib/i18n/routing";
import { WORN_BY_YOU_MIN_REVIEWS, type WornByYouReview } from "@/lib/reviews/worn-by-you";

const TILTS = ["md:-rotate-3", "md:rotate-2", "md:-rotate-[1.5deg]", "md:rotate-3", "md:-rotate-2", "md:rotate-[1.5deg]"];

/** Published reviews as postcards: the product photo is the stamp. */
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
      className="relative z-20 overflow-hidden bg-[#ECEEF1] px-[6vw] py-20 text-[#171513] md:py-28"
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

        <ul className="mt-12 flex snap-x snap-mandatory gap-4 overflow-x-auto py-4 md:mt-16 md:flex-wrap md:justify-center md:gap-0 md:overflow-visible">
          {reviews.map((review, index) => (
            <li
              key={review.id}
              className="flex w-[84%] flex-none snap-start md:-mx-2 md:-my-1.5 md:w-[360px]"
            >
              <Link
                href={localePath(locale, `/products/${review.product.slug}`)}
                className={`relative flex min-h-[250px] w-full flex-col justify-between bg-white p-[26px] pb-[22px] shadow-[0_14px_34px_-18px_rgba(23,21,19,0.45)] transition duration-200 hover:z-10 hover:-translate-y-2.5 hover:rotate-0 focus-visible:z-10 focus-visible:rotate-0 motion-reduce:transition-none ${TILTS[index % TILTS.length]}`}
              >
                {review.product.image ? (
                  <span
                    aria-hidden="true"
                    className="absolute right-[18px] top-[18px] h-[90px] w-[74px] bg-white p-[5px] outline-dotted outline-2 outline-offset-1 outline-[#d8dade]"
                  >
                    <span className="relative block h-full w-full">
                      <Image src={review.product.image} alt="" fill sizes="64px" className="object-cover" />
                    </span>
                  </span>
                ) : null}
                <span
                  aria-hidden="true"
                  className="absolute right-[84px] top-[34px] grid h-[76px] w-[76px] -rotate-[14deg] place-content-center rounded-full border-[1.5px] border-[#a6192e] text-center font-sans text-[8px] font-bold leading-[1.5] tracking-[0.18em] text-[#a6192e] opacity-55"
                >
                  SYNARAVA
                  <br />
                  PORTUGAL
                </span>
                <q className="mt-24 line-clamp-6 font-serif text-[23px] italic leading-[1.28]">{review.quote}</q>
                <span className="mt-[22px] flex items-baseline justify-between gap-3 border-t border-[#d8dade] pt-3">
                  <span className="min-w-0 font-sans">
                    {review.authorFirstName ? (
                      <span className="block text-sm font-semibold">{review.authorFirstName}</span>
                    ) : null}
                    <span className="mt-1 block text-xs text-[#625f5a]">{review.product.title}</span>
                  </span>
                  <span
                    role="img"
                    aria-label={t("wornByYou.rating", { rating: review.rating })}
                    className="flex-none text-sm tracking-[0.1em] text-[#a6192e]"
                  >
                    {"★".repeat(review.rating)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>

        <div className="mt-8 flex justify-end font-sans text-sm">
          <Link href={localePath(locale, "/shop")} className="text-[#171513] underline underline-offset-[6px]">
            {t("wornByYou.shop")}
          </Link>
        </div>
      </div>
    </section>
  );
}
