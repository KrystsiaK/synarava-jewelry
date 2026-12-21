"use client";

import Image from "next/image";
import { motion, useReducedMotion } from "motion/react";

import { RichText } from "@/components/content/rich-text";
import { PerformanceVideo } from "@/components/media/performance-video";
import { VideoPlaybackButton } from "@/components/media/video-playback-button";
import { DisplayHeading, PrimaryCtaButton } from "@/components/ui";
import { WornByYou } from "@/components/reviews/worn-by-you";
import { useVideoPlayback } from "@/lib/hooks/use-video-playback";
import { plainTextFromRichText } from "@/lib/content/rich-text";
import { resolveHeroBackdrop } from "@/lib/media/hero-media";
import type { WornByYouReview } from "@/lib/reviews/worn-by-you";

const ease = [0.22, 1, 0.36, 1] as const;

type AboutPageProps = {
  title: string;
  excerpt: string;
  eyebrow: string;
  ctaHref: string;
  ctaLabel: string;
  secondaryTitle?: string;
  secondaryBody: string;
  quote?: string;
  heroVideoSrc?: string;
  heroImage?: string;
  heroImageAlt?: string;
  materialVideoSrc?: string;
  /** Published reviews for Worn by you (≥3 or null). Server-mapped; no PII. */
  wornByYouReviews?: WornByYouReview[] | null;
};

function AboutHero({
  title,
  excerpt,
  eyebrow,
  heroVideoSrc,
  heroImage,
  heroImageAlt,
}: Pick<AboutPageProps, "title" | "excerpt" | "eyebrow" | "heroVideoSrc" | "heroImage" | "heroImageAlt">) {
  const reduceMotion = useReducedMotion();
  const { videoRef, isPlaying, onPlay, onPause, toggle } = useVideoPlayback(Boolean(reduceMotion));
  const backdrop = resolveHeroBackdrop({ videoSrc: heroVideoSrc, imageSrc: heroImage });
  const alt = heroImageAlt?.trim() ?? "";

  return (
    <header data-component="AboutHero" className="about-hero relative flex min-h-[100svh] items-end bg-background text-foreground">
      <div className="absolute inset-0 overflow-hidden">
      <motion.div
        className="absolute inset-0"
        initial={false}
        animate={reduceMotion ? undefined : { scale: [1.02, 1.08] }}
        transition={{ duration: 12, ease: "linear", repeat: Infinity, repeatType: "mirror" }}
      >
        {backdrop.mode === "video" ? (
          <PerformanceVideo
            ref={videoRef}
            src={backdrop.sources[0]}
            poster={backdrop.poster}
            eager
            className="h-full w-full object-cover"
            autoPlay={!reduceMotion}
            muted
            loop
            playsInline
            preload="metadata"
            aria-hidden="true"
            onPlay={onPlay}
            onPause={onPause}
          />
        ) : backdrop.mode === "image" ? (
          <Image
            src={backdrop.src}
            alt={alt}
            fill
            preload
            sizes="100vw"
            quality={85}
            className="object-cover object-center"
            aria-hidden={alt ? undefined : true}
          />
        ) : null}
      </motion.div>
      </div>

      {backdrop.mode === "video" ? (
        <VideoPlaybackButton isPlaying={isPlaying} onToggle={toggle} className="absolute right-4 top-28 z-20 grid size-11 place-items-center border border-white/35 bg-black/45 text-white transition-colors hover:bg-black/70" />
      ) : null}

      <div className="about-hero-overlay absolute inset-0" />

      <div className="site-shell relative z-10 grid w-full gap-8 pb-14 pt-40 md:grid-cols-12 md:pb-20">
        <motion.div
          className="md:col-span-9"
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, ease }}
        >
          {eyebrow ? (
            <p className="mb-5 text-[0.68rem] font-semibold uppercase tracking-[0.24em] text-[#d65b7a]">
              {eyebrow}
            </p>
          ) : null}
          {title ? (
            <DisplayHeading
              text={title}
              className="max-w-[12ch] text-[clamp(3.25rem,8.2vw,7.6rem)] leading-[0.84] tracking-[-0.04em]"
            />
          ) : null}
        </motion.div>

        <motion.div
          className="md:col-span-5 md:col-start-8"
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.18, ease }}
        >
          {excerpt ? <RichText content={excerpt} className="text-base leading-8 text-foreground/70" /> : null}
        </motion.div>
      </div>
    </header>
  );
}

function AboutCopy({
  title,
  body,
  ctaHref,
  ctaLabel,
}: {
  title?: string;
  body: string;
  ctaHref: string;
  ctaLabel: string;
}) {
  if (!title && !body) return null;

  return (
    <section data-component="AboutCopy" className="bg-surface py-24 text-foreground md:py-40">
      <div className="site-shell grid gap-10 md:grid-cols-12">
        {title ? (
          <DisplayHeading
            as="h2"
            text={title}
            className="text-balance text-[clamp(3rem,7vw,6.5rem)] leading-[0.9] tracking-[-0.035em] md:col-span-7"
          />
        ) : null}
        {body ? (
          <RichText
            content={body}
            className="max-w-xl text-pretty text-base leading-8 text-foreground/68 md:col-span-5 md:pt-4 md:text-lg"
          />
        ) : null}
        {ctaHref && ctaLabel ? (
          <div className="md:col-span-12">
            <PrimaryCtaButton href={ctaHref}>{ctaLabel}</PrimaryCtaButton>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function MovementStory({
  title,
  videoSrc,
}: {
  title?: string;
  videoSrc?: string;
}) {
  const reduceMotion = useReducedMotion();
  const { videoRef, isPlaying, onPlay, onPause, toggle } = useVideoPlayback(Boolean(reduceMotion));
  if (!title || !videoSrc) return null;

  return (
    <section data-component="MovementStory" className="about-movement relative min-h-[100svh] overflow-hidden bg-background text-foreground">
      <PerformanceVideo
        ref={videoRef}
        src={videoSrc}
        className="absolute inset-0 h-full w-full object-cover"
        autoPlay={!reduceMotion}
        muted
        loop
        playsInline
        preload="metadata"
        aria-hidden="true"
        onPlay={onPlay}
        onPause={onPause}
      />
      <div className="about-movement-overlay absolute inset-0" />
      <VideoPlaybackButton isPlaying={isPlaying} onToggle={toggle} className="absolute right-4 top-4 z-20 grid size-11 place-items-center border border-white/35 bg-black/45 text-white transition-colors hover:bg-black/70" />
      <div className="site-shell relative z-10 flex min-h-[100svh] items-end py-28 md:py-36">
        <DisplayHeading
          as="h2"
          text={plainTextFromRichText(title)}
          className="max-w-4xl text-[clamp(3rem,7vw,7rem)] leading-[0.88] tracking-[-0.04em]"
        />
      </div>
    </section>
  );
}

export function AboutPage(props: AboutPageProps) {
  return (
    <main data-component="AboutPage" className="about-experience min-h-screen overflow-x-clip bg-background text-foreground">
      <AboutHero
        title={props.title}
        excerpt={props.excerpt}
        eyebrow={props.eyebrow}
        heroVideoSrc={props.heroVideoSrc}
        heroImage={props.heroImage}
        heroImageAlt={props.heroImageAlt}
      />
      <AboutCopy
        title={props.secondaryTitle}
        body={props.secondaryBody}
        ctaHref={props.ctaHref}
        ctaLabel={props.ctaLabel}
      />
      <WornByYou reviews={props.wornByYouReviews} />
      <MovementStory title={props.quote} videoSrc={props.materialVideoSrc} />
    </main>
  );
}
