"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { CaretDown as ChevronDown } from "@phosphor-icons/react/ssr";

import { RichText } from "@/components/content/rich-text";
import { plainTextFromRichText } from "@/lib/content/rich-text";
import { useTranslations } from "@/lib/i18n/context";

const HEIGHT_MS = 380;
const HEIGHT_TRANSITION = `height ${HEIGHT_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;

function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    (onStoreChange) => {
      if (typeof window === "undefined") return () => {};
      const media = window.matchMedia("(prefers-reduced-motion: reduce)");
      media.addEventListener("change", onStoreChange);
      return () => media.removeEventListener("change", onStoreChange);
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

export function ExpandableText({
  summary,
  description,
  className,
}: {
  summary: string;
  description: string;
  /** Optional spacing override (e.g. tighter gap on pairing PDP). */
  className?: string;
}) {
  const { t } = useTranslations();
  const [expanded, setExpanded] = useState(false);
  const reduceMotion = usePrefersReducedMotion();
  const descriptionId = useId();
  const contentRef = useRef<HTMLDivElement>(null);
  const clipRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const animatingRef = useRef(false);
  const lastToggleAtRef = useRef(0);

  const summaryText = summary.trim();
  const completeText = description.trim() || summaryText;
  const canExpand =
    plainTextFromRichText(completeText) !== plainTextFromRichText(summaryText);
  const visibleText = expanded ? completeText : summaryText;

  const releaseClipHeight = useCallback(() => {
    const clip = clipRef.current;
    if (!clip) return;
    animatingRef.current = false;
    clip.style.height = "auto";
    clip.style.transition = "";
  }, []);

  const handleTransitionEnd = useCallback(
    (event: React.TransitionEvent<HTMLDivElement>) => {
      if (event.target !== clipRef.current) return;
      if (event.propertyName !== "height") return;
      releaseClipHeight();
    },
    [releaseClipHeight],
  );

  const applyTargetHeightAfterSwap = useCallback(() => {
    const clip = clipRef.current;
    const content = contentRef.current;
    if (!clip || !content || !animatingRef.current) return;
    void clip.offsetHeight;
    clip.style.height = `${content.scrollHeight}px`;
  }, []);

  useLayoutEffect(() => {
    if (reduceMotion || !animatingRef.current) return;
    applyTargetHeightAfterSwap();
  }, [expanded, visibleText, reduceMotion, applyTargetHeightAfterSwap]);

  const handleToggle = useCallback(() => {
    const now = performance.now();
    if (now - lastToggleAtRef.current < 120) return;
    lastToggleAtRef.current = now;

    const next = !expanded;

    if (reduceMotion) {
      setExpanded(next);
      return;
    }

    const clip = clipRef.current;
    const content = contentRef.current;
    if (!clip || !content) {
      setExpanded(next);
      return;
    }

    if (animatingRef.current) {
      clip.style.transition = "none";
      clip.style.height = `${clip.getBoundingClientRect().height}px`;
      void clip.offsetHeight;
    }

    animatingRef.current = true;
    clip.style.overflow = "hidden";
    clip.style.transition = HEIGHT_TRANSITION;
    clip.style.height = `${content.scrollHeight}px`;
    void clip.offsetHeight;

    setExpanded(next);
  }, [expanded, reduceMotion]);

  useEffect(() => {
    const button = toggleRef.current;
    if (!button) return;
    const onTouchEnd = () => {
      handleToggle();
    };
    button.addEventListener("touchend", onTouchEnd);
    return () => button.removeEventListener("touchend", onTouchEnd);
  }, [handleToggle]);

  if (!plainTextFromRichText(visibleText)) return null;

  const textBlock = (
    <div
      ref={contentRef}
      id={descriptionId}
      className="text-pretty text-sm leading-[1.65] text-foreground/76 md:text-base md:leading-[1.75]"
    >
      <RichText content={visibleText} />
    </div>
  );

  return (
    <div
      data-component="ExpandableText"
      className={className ?? "mt-4 max-w-[60ch] md:mt-6"}
    >
      <div
        ref={clipRef}
        data-expandable-text-clip="true"
        onTransitionEnd={reduceMotion ? undefined : handleTransitionEnd}
        style={reduceMotion ? undefined : { overflow: "hidden" }}
      >
        {textBlock}
      </div>

      {canExpand ? (
        <button
          ref={toggleRef}
          type="button"
          data-expandable-text-toggle="true"
          onClick={handleToggle}
          className="group mt-2 inline-flex min-h-11 touch-manipulation items-center gap-3 py-2 text-left font-sans text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-couture-red underline-offset-4 outline-none transition-colors hover:text-couture-red/80 focus-visible:underline motion-reduce:transition-none"
          aria-controls={descriptionId}
          aria-expanded={expanded}
        >
          <span>{expanded ? t("product.showLess") : t("product.readFullStory")}</span>
          <span className="inline-flex w-10 items-center" aria-hidden="true">
            <span
              data-expandable-text-line="true"
              className={`h-px origin-right bg-current transition-transform duration-300 motion-reduce:transition-none ${
                expanded ? "w-5 scale-x-75" : "w-5 group-hover:scale-x-125"
              }`}
            />
            <ChevronDown
              data-expandable-text-chevron="true"
              className={`-ml-px size-3.5 shrink-0 transition-transform duration-300 motion-reduce:transition-none ${
                expanded ? "rotate-180" : ""
              }`}
              strokeWidth={1.5}
            />
          </span>
        </button>
      ) : null}
    </div>
  );
}