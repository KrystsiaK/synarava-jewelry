"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";

import { AnimatedModal } from "@/components/ui/animated-modal";
import type { ProductSummary } from "@/lib/content/catalog";
import { useTranslations } from "@/lib/i18n/context";
import {
  buildStorefrontProductGallery,
  normalizeGallerySrc,
} from "@/lib/media/product-gallery";

type GalleryProduct = Pick<ProductSummary, "title" | "image" | "commerceMedia">;

function galleryMedia(product: GalleryProduct) {
  // commerceMedia is the sole gallery SoT from catalog (OUR tree order).
  // product.image is card/OG cover only — never prepended onto a non-empty tree.
  return buildStorefrontProductGallery({
    media: product.commerceMedia,
    featuredFallback: product.image
      ? { src: product.image, alt: product.title, width: null, height: null }
      : null,
  });
}

type LeadingMediaItem = {
  src: string;
  alt: string;
  width: number | null;
  height: number | null;
  /** When set, one gallery frame shows src + companion side-by-side. */
  companionSrc?: string;
  companionAlt?: string;
};

type LeadingMedia = LeadingMediaItem[];

export function ProductMediaGallery({
  product,
  leadingMedia,
  mediaMode = "prepend",
}: {
  product: GalleryProduct;
  /** Pair photo or side-by-side frames shown first while a partner is selected. */
  leadingMedia?: LeadingMedia;
  /**
   * `prepend` (default): leading frames then product media.
   * `replace`: only leading frames (pairing gallery — zero product photos).
   */
  mediaMode?: "prepend" | "replace";
}) {
  // Remount resets activeIndex / zoom without a sync setState-in-effect.
  const leadingKey = leadingMedia?.map((item) =>
    item.companionSrc ? `${item.src}+${item.companionSrc}` : item.src,
  ).join("|") ?? "";
  return (
    <ProductMediaGalleryInner
      key={`${product.title}::${mediaMode}::${leadingKey}`}
      product={product}
      leadingMedia={leadingMedia}
      mediaMode={mediaMode}
    />
  );
}

function ProductMediaGalleryInner({
  product,
  leadingMedia,
  mediaMode = "prepend",
}: {
  product: GalleryProduct;
  leadingMedia?: LeadingMedia;
  mediaMode?: "prepend" | "replace";
}) {
  const { t } = useTranslations();
  const baseMedia = galleryMedia(product);
  const leading = leadingMedia ?? [];
  const leadingSrcKeys = new Set(
    leading.flatMap((item) =>
      [item.src, item.companionSrc].filter(Boolean).map((src) => normalizeGallerySrc(src as string)),
    ),
  );
  // Drop current-product frames already shown in a side-by-side leading composite.
  const media = mediaMode === "replace"
    ? leading
    : [
        ...leading,
        ...baseMedia.filter((item) => !leadingSrcKeys.has(normalizeGallerySrc(item.src))),
      ];
  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [failedSources, setFailedSources] = useState<Set<string>>(() => new Set());
  const zoomScrollRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);
  const active = media[activeIndex] ?? media[0];
  const count = media.length;

  // Zooming in centers the pan area instead of leaving it scrolled to the
  // top-left corner (REV-24) — the browser's own scroll handles the actual
  // panning (touch drag, mouse drag via native scrollbar/trackpad, and arrow
  // keys once focused), so no custom gesture tracking is needed.
  useEffect(() => {
    const node = zoomScrollRef.current;
    if (!zoomed || !node) return;
    node.scrollLeft = (node.scrollWidth - node.clientWidth) / 2;
    node.scrollTop = (node.scrollHeight - node.clientHeight) / 2;
    node.focus({ preventScroll: true });
  }, [zoomed, activeIndex]);

  if (!active) return null;

  function select(index: number) {
    setActiveIndex(index);
    setZoomed(false);
  }

  function move(direction: -1 | 1) {
    select((activeIndex + direction + count) % count);
  }

  function markFailed(src: string) {
    setFailedSources((current) => new Set(current).add(src));
  }

  const position = `${String(activeIndex + 1).padStart(2, "0")} / ${String(count).padStart(2, "0")}`;
  const activeCompanion = "companionSrc" in active ? active.companionSrc : undefined;
  const activeCompanionAlt = "companionAlt" in active ? active.companionAlt : undefined;

  return (
    <section data-component="ProductMediaGallery" aria-label={t("product.galleryLabel")} className="min-w-0">
      <div className="relative grid md:grid-cols-[4.5rem_minmax(0,1fr)] md:gap-4">
        <div
          className="order-2 flex justify-center max-md:absolute max-md:inset-x-0 max-md:bottom-7 max-md:z-10 md:order-1 md:grid md:max-h-[42rem] md:content-start md:justify-stretch md:gap-2 md:overflow-y-auto" // pragma: allowlist secret
        >
          {media.map((item, index) => {
            const companion = "companionSrc" in item ? item.companionSrc : undefined;
            return (
            <button
              key={`${item.src}-${companion ?? ""}-${index}`}
              type="button"
              aria-label={t("product.showImage", { current: index + 1, total: count })}
              aria-pressed={index === activeIndex}
              onClick={() => select(index)}
              className="group/thumb relative grid h-6 min-w-6 shrink-0 place-items-center overflow-hidden transition-[border-color] duration-200 md:h-[4.5rem] md:w-full md:border md:border-foreground/16 md:bg-surface md:hover:border-foreground/55 md:aria-pressed:border-couture-red"
            >
              {/* Phones: a dot over the photo instead of a thumbnail. */}
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 bg-white/65 shadow-[0_0_3px_rgba(0,0,0,0.45)] transition-[width] duration-200 group-aria-pressed/thumb:w-[1.125rem] group-aria-pressed/thumb:bg-white md:hidden"
              />
              {companion ? (
                <span className="absolute inset-0 grid grid-cols-2 gap-px bg-foreground/10 max-md:hidden">
                  <span className="relative">
                    <Image src={item.src} alt="" fill sizes="36px" className="object-cover" onError={() => markFailed(item.src)} />
                  </span>
                  <span className="relative">
                    <Image src={companion} alt="" fill sizes="36px" className="object-cover" onError={() => markFailed(companion)} />
                  </span>
                </span>
              ) : failedSources.has(item.src) ? (
                <span className="absolute inset-0 grid place-items-center text-xs text-foreground/55 max-md:hidden" aria-hidden="true">×</span>
              ) : (
                <Image
                  src={item.src}
                  alt=""
                  fill
                  sizes="72px"
                  className="object-cover max-md:hidden"
                  onError={() => markFailed(item.src)}
                />
              )}
            </button>
            );
          })}
        </div>

        <button
          type="button"
          aria-label={t("product.enlargeImage", { current: activeIndex + 1, total: count })}
          onClick={() => setLightboxOpen(true)}
          onTouchStart={(event) => { touchStartX.current = event.touches[0]?.clientX ?? null; }}
          onTouchEnd={(event) => {
            const delta = (event.changedTouches[0]?.clientX ?? 0) - (touchStartX.current ?? 0);
            if (touchStartX.current == null || count < 2 || Math.abs(delta) < 40) return;
            event.preventDefault(); // a swipe must not also open the lightbox
            move(delta < 0 ? 1 : -1);
          }}
          className="group relative order-1 h-[var(--pdp-photo-height)] touch-pan-y overflow-hidden bg-surface md:order-2"
        >
          {activeCompanion ? (
            <span className="absolute inset-0 grid grid-cols-2 gap-px bg-foreground/10">
              <span className="relative">
                <Image
                  key={active.src}
                  src={active.src}
                  alt={active.alt || product.title}
                  fill
                  preload={activeIndex === 0}
                  quality={75}
                  sizes="(max-width: 767px) 50vw, 29vw"
                  className="object-cover"
                  onError={() => markFailed(active.src)}
                />
              </span>
              <span className="relative">
                <Image
                  key={activeCompanion}
                  src={activeCompanion}
                  alt={activeCompanionAlt || product.title}
                  fill
                  quality={75}
                  sizes="(max-width: 767px) 50vw, 29vw"
                  className="object-cover"
                  onError={() => markFailed(activeCompanion)}
                />
              </span>
            </span>
          ) : failedSources.has(active.src) ? (
            <span className="absolute inset-0 grid place-items-center text-sm text-foreground/55">{t("product.imageUnavailable")}</span>
          ) : (
            <Image
              key={active.src}
              src={active.src}
              alt={active.alt || product.title}
              fill
              preload={activeIndex === 0}
              quality={75}
              sizes="(max-width: 767px) 100vw, 58vw"
              className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.012] motion-reduce:transition-none"
              onError={() => markFailed(active.src)}
            />
          )}
          <span className="absolute left-3 top-3 max-md:hidden bg-background/90 px-2.5 py-1.5 text-[0.65rem] font-semibold tracking-[0.14em] text-foreground backdrop-blur-sm">
            {position}
          </span>
          <span className="absolute bottom-3 right-3 flex max-md:hidden min-h-11 items-center gap-2 bg-background/92 px-3.5 text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-foreground backdrop-blur-sm transition-colors group-hover:bg-background">
            <ZoomIcon /> {t("product.viewLarger")}
          </span>
        </button>
      </div>

      <AnimatedModal
        open={lightboxOpen}
        onClose={() => { setLightboxOpen(false); setZoomed(false); }}
        ariaLabel={t("product.expandedImage")}
        className="pointer-events-auto relative h-[calc(100svh-1rem)] w-[calc(100vw-1rem)] max-w-[96rem] overflow-hidden bg-[#0d0d0f] text-white md:h-[calc(100svh-3rem)] md:w-[calc(100vw-3rem)]"
        portalClassName="product-lightbox-root"
        zIndexClassName="z-[80]"
        backdropZIndexClassName="z-[75]"
      >
        <div
          className="relative h-full w-full"
          onKeyDown={(event) => {
            // Arrow keys pan the zoomed image (native scroll) instead of
            // switching photos while zoomed (REV-24).
            if (zoomed) return;
            if (event.key === "ArrowLeft" && count > 1) move(-1);
            if (event.key === "ArrowRight" && count > 1) move(1);
          }}
        >
          {zoomed ? (
            <div
              ref={zoomScrollRef}
              tabIndex={0}
              className="absolute inset-0 cursor-grab overflow-auto focus:outline-none active:cursor-grabbing"
            >
              <div className="relative h-[170%] w-[170%]">
                {activeCompanion ? (
                  <span className="absolute inset-0 grid grid-cols-2 gap-px bg-white/10">
                    <span className="relative">
                      <Image
                        key={`expanded-zoom-${active.src}`}
                        src={active.src}
                        alt={active.alt || product.title}
                        fill
                        sizes="85vw"
                        quality={75}
                        className="object-contain"
                      />
                    </span>
                    <span className="relative">
                      <Image
                        key={`expanded-zoom-${activeCompanion}`}
                        src={activeCompanion}
                        alt={activeCompanionAlt || product.title}
                        fill
                        sizes="85vw"
                        quality={75}
                        className="object-contain"
                      />
                    </span>
                  </span>
                ) : (
                  <Image
                    key={`expanded-${active.src}`}
                    src={active.src}
                    alt={active.alt || product.title}
                    fill
                    sizes="170vw"
                    quality={75}
                    className="object-contain"
                  />
                )}
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setZoomed(true)}
              aria-label={t("product.zoomIn")}
              className="absolute inset-0 cursor-zoom-in"
            >
              {activeCompanion ? (
                <span className="absolute inset-0 grid grid-cols-2 gap-px bg-white/10">
                  <span className="relative">
                    <Image
                      key={`expanded-${active.src}`}
                      src={active.src}
                      alt={active.alt || product.title}
                      fill
                      sizes="50vw"
                      quality={75}
                      className="object-contain"
                    />
                  </span>
                  <span className="relative">
                    <Image
                      key={`expanded-${activeCompanion}`}
                      src={activeCompanion}
                      alt={activeCompanionAlt || product.title}
                      fill
                      sizes="50vw"
                      quality={75}
                      className="object-contain"
                    />
                  </span>
                </span>
              ) : (
                <Image
                  key={`expanded-${active.src}`}
                  src={active.src}
                  alt={active.alt || product.title}
                  fill
                  sizes="100vw"
                  quality={75}
                  className="object-contain"
                />
              )}
            </button>
          )}

          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/65 to-transparent p-4 pb-12 md:p-6 md:pb-16">
            <span className="text-xs font-semibold tracking-[0.18em] text-white/82">{position}</span>
            <div className="pointer-events-auto flex items-center gap-2">
              {zoomed ? (
                <button
                  type="button"
                  onClick={() => setZoomed(false)}
                  aria-label={t("product.zoomOut")}
                  className="flex min-h-11 items-center gap-2 border border-white/35 bg-black/25 px-3 text-xs font-semibold uppercase tracking-[0.12em] transition-colors hover:bg-white hover:text-black"
                >
                  <ZoomIcon />
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => { setLightboxOpen(false); setZoomed(false); }}
                className="flex min-h-11 items-center gap-2 border border-white/35 bg-black/25 px-3 text-xs font-semibold uppercase tracking-[0.12em] transition-colors hover:bg-white hover:text-black"
                aria-label={t("product.closeExpandedImage")}
              >
                <CloseIcon /> <span className="hidden sm:inline">{t("product.close")}</span>
              </button>
            </div>
          </div>

          {count > 1 && !zoomed ? (
            <div className="pointer-events-none absolute inset-x-3 top-1/2 flex -translate-y-1/2 justify-between md:inset-x-6">
              <GalleryArrow label={t("product.previousImage")} direction="left" onClick={() => move(-1)} />
              <GalleryArrow label={t("product.nextImage")} direction="right" onClick={() => move(1)} />
            </div>
          ) : null}
        </div>
      </AnimatedModal>
    </section>
  );
}

function GalleryArrow({ label, direction, onClick }: { label: string; direction: "left" | "right"; onClick: () => void }) {
  return (
    <button data-component="GalleryArrow" type="button" aria-label={label} onClick={onClick} className="pointer-events-auto grid size-12 place-items-center border border-white/35 bg-black/30 transition-colors hover:bg-white hover:text-black md:size-14">
      <ArrowIcon direction={direction} />
    </button>
  );
}

function ZoomIcon() {
  return <svg data-component="ZoomIcon" aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5M10.5 7v7M7 10.5h7" /></svg>;
}

function CloseIcon() {
  return <svg data-component="CloseIcon" aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m5 5 14 14M19 5 5 19" /></svg>;
}

function ArrowIcon({ direction }: { direction: "left" | "right" }) {
  return <svg data-component="ArrowIcon" aria-hidden="true" viewBox="0 0 24 24" className={`size-5 ${direction === "right" ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.7"><path d="m14.5 5-7 7 7 7" /></svg>;
}
