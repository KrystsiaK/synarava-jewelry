"use client";

import Image from "next/image";
import { motion, useReducedMotion } from "motion/react";

import { DisplayHeading } from "@/components/ui";
import { useTranslations } from "@/lib/i18n/context";
import {
  WORN_BY_YOU_MIN_REVIEWS,
  reviewPhotoPublicSrc,
  type WornByYouReview,
} from "@/lib/reviews/worn-by-you";

const TILE_EASE = [0.22, 1, 0.36, 1] as const;
const TILE_DURATION = 0.14;

function WornByYouTile({
  review,
  index,
  reduceMotion,
}: {
  review: WornByYouReview;
  index: number;
  reduceMotion: boolean;
}) {
  const { t } = useTranslations();
  const hasPhoto = Boolean(review.photo);
  const photoAlt = t("wornByYou.photoAlt", { name: review.authorFirstName });
  const delay = reduceMotion ? 0 : Math.min(index * 0.03, 0.06);

  return (
    <motion.article
      data-worn-tile={hasPhoto ? "photo" : "text"}
      className="worn-by-you-tile group relative flex h-[22rem] w-[min(78vw,18.5rem)] shrink-0 snap-start flex-col overflow-hidden border border-[#171513]/14 bg-[#F7F7F5] md:h-[26rem] md:w-[20.5rem]"
      initial={reduceMotion ? false : { opacity: 0, y: 12 }}
      whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-8%" }}
      transition={{ duration: TILE_DURATION, delay, ease: TILE_EASE }}
    >
      {hasPhoto && review.photo ? (
        <div className="relative min-h-0 flex-1 overflow-hidden bg-[#e3ddd5]">
          <Image
            src={reviewPhotoPublicSrc(review.photo.id)}
            alt={photoAlt}
            width={review.photo.width}
            height={review.photo.height}
            sizes="(max-width: 768px) 78vw, 328px"
            className="h-full w-full object-cover transition-transform duration-[180ms] ease-out group-hover:scale-[1.02] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
          />
        </div>
      ) : (
        <div className="relative min-h-0 flex-1 bg-[#F7F7F5]" aria-hidden="true">
          <div className="absolute inset-0 opacity-[0.04]" style={{
            backgroundImage:
              "linear-gradient(#171513 1px, transparent 1px), linear-gradient(90deg, #171513 1px, transparent 1px)",
            backgroundSize: "28px 28px",
          }} />
        </div>
      )}

      <div className="relative z-10 flex shrink-0 flex-col gap-2 bg-[#a6192e] px-4 py-4 text-[#F7F7F5] md:px-5 md:py-5">
        {review.title ? (
          <h3 className="font-serif text-[clamp(1.15rem,2.4vw,1.45rem)] leading-[1.05] tracking-[-0.02em]">
            {review.title}
          </h3>
        ) : null}
        {review.body ? (
          <p className="line-clamp-3 font-sans text-[0.78rem] font-medium leading-relaxed text-[#F7F7F5]/88">
            {review.body}
          </p>
        ) : null}
        {review.authorFirstName ? (
          <p className="mt-1 font-sans text-[0.58rem] font-bold uppercase tracking-[0.18em] text-[#F7F7F5]/72">
            {review.authorFirstName}
          </p>
        ) : null}
      </div>
    </motion.article>
  );
}

export function WornByYou({
  reviews,
}: {
  reviews: WornByYouReview[] | null | undefined;
}) {
  const { t } = useTranslations();
  const reduceMotion = useReducedMotion() ?? false;

  if (!reviews || reviews.length < WORN_BY_YOU_MIN_REVIEWS) {
    return null;
  }

  const regionLabel = t("wornByYou.regionLabel");
  const title = t("wornByYou.title");
  const eyebrow = t("wornByYou.eyebrow");

  return (
    <section
      data-component="WornByYou"
      aria-label={regionLabel}
      className="worn-by-you relative z-20 bg-[#F7F7F5] px-5 py-16 text-[#171513] md:px-[4vw] md:py-24"
    >
      <div className="mx-auto max-w-[90rem]"> {/* pragma: allowlist secret */}
        <header className="mb-10 border-b border-[#171513]/15 pb-8 md:mb-12 md:pb-10">
          <p className="mb-3 font-sans text-[0.62rem] font-bold uppercase tracking-[0.28em] text-[#a6192e]">
            {eyebrow}
          </p>
          <DisplayHeading
            as="h2"
            text={title}
            className="max-w-[12ch] text-balance text-[clamp(2.6rem,6vw,4.5rem)] font-medium uppercase leading-[0.88] tracking-[-0.035em] text-[#171513]"
          />
        </header>

        <div
          data-worn-strip
          role="group"
          tabIndex={0}
          aria-label={regionLabel}
          className="flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain pb-3 outline-none focus-visible:ring-2 focus-visible:ring-[#a6192e] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F7F7F5] md:gap-5" // pragma: allowlist secret
        >
          {reviews.map((review, index) => (
            <WornByYouTile
              key={review.id}
              review={review}
              index={index}
              reduceMotion={reduceMotion}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
