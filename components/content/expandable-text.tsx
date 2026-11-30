"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { CaretDown as ChevronDown } from "@phosphor-icons/react/ssr";
import { motion, useReducedMotion } from "motion/react";

import { RichText } from "@/components/content/rich-text";
import { plainTextFromRichText } from "@/lib/content/rich-text";
import { useTranslations } from "@/lib/i18n/context";

const ease = [0.22, 1, 0.36, 1] as const;
const HEIGHT_MS = 0.38;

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
  const reduceMotion = useReducedMotion() ?? false;
  const descriptionId = useId();
  const contentRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | "auto">("auto");

  const summaryText = summary.trim();
  const completeText = description.trim() || summaryText;
  const canExpand =
    plainTextFromRichText(completeText) !== plainTextFromRichText(summaryText);
  const visibleText = expanded ? completeText : summaryText;

  const measureContentHeight = () => contentRef.current?.scrollHeight ?? 0;

  useLayoutEffect(() => {
    if (reduceMotion) return;
    const measured = measureContentHeight();
    if (measured > 0) setHeight(measured);
  }, [expanded, visibleText, reduceMotion]);

  if (!plainTextFromRichText(visibleText)) return null;

  const handleToggle = () => {
    if (reduceMotion) {
      setExpanded((current) => !current);
      return;
    }
    const measured = measureContentHeight();
    if (measured > 0) setHeight(measured);
    setExpanded((current) => !current);
  };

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
      {reduceMotion ? (
        <div data-expandable-text-clip="true">{textBlock}</div>
      ) : (
        <motion.div
          data-expandable-text-clip="true"
          initial={false}
          animate={{ height }}
          transition={{ duration: HEIGHT_MS, ease }}
          style={{ overflow: "hidden" }}
          onAnimationComplete={() => setHeight("auto")}
        >
          {textBlock}
        </motion.div>
      )}

      {canExpand ? (
        <button
          type="button"
          data-expandable-text-toggle="true"
          onClick={handleToggle}
          className="group mt-2 inline-flex min-h-11 items-center gap-3 py-2 text-left font-sans text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-couture-red underline-offset-4 outline-none transition-colors hover:text-couture-red/80 focus-visible:underline motion-reduce:transition-none"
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