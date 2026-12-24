"use client";

import { ArrowRight } from "@phosphor-icons/react/ssr";

import { artifactButtonClasses } from "./artifact-button";
import { MagneticButton } from "./magnetic-button";

interface PrimaryCtaButtonProps {
  href?: string;
  children: React.ReactNode;
  className?: string;
  onClick?: (event: React.MouseEvent<HTMLElement>) => void;
  disabled?: boolean;
  type?: "button" | "submit" | "reset";
  /** Full-width variant: label left, this (e.g. the price) right, no arrow. */
  trailing?: React.ReactNode;
}

export const PRIMARY_CTA_SHAPE_CLASS =
  "[clip-path:polygon(4%_0,100%_7%,94%_100%,0_88%)]";

/** Same slanted cut, scaled down so a full-width button keeps gentle corners. */
const WIDE_CTA_SHAPE_CLASS =
  "[clip-path:polygon(1.6%_0,100%_6%,98%_100%,0_91%)]";

export function PrimaryCtaButton({
  href,
  children,
  className,
  onClick,
  disabled,
  type,
  trailing,
}: PrimaryCtaButtonProps) {
  return (
    <MagneticButton
      href={href}
      onClick={onClick}
      disabled={disabled}
      type={type}
      magnetic={!trailing}
      className={artifactButtonClasses({
        variant: "primary",
        size: "lg",
        className: `relative overflow-hidden py-0 ${
          trailing
            ? `h-[3.375rem] w-full justify-between px-6 !text-[0.8125rem] tracking-[0.06em] sm:!text-sm lg:h-[3.875rem] xl:!text-base xl:tracking-[0.14em] lg:px-8 ${WIDE_CTA_SHAPE_CLASS}`
            : `h-14 ${PRIMARY_CTA_SHAPE_CLASS}`
        } ${className ?? ""}`,
      })}
    >
      <span className={`relative z-10 ${trailing ? "whitespace-nowrap text-left" : ""}`}>{children}</span>
      {trailing ? (
        <span
          aria-live="polite"
          className="relative z-10 shrink-0 font-serif text-[1.45rem] font-semibold normal-case leading-none tracking-normal lining-nums lg:text-[1.7rem]"
        >
          {trailing}
        </span>
      ) : (
        <ArrowRight
          className="relative z-10 size-3.5 transition-transform duration-300 group-hover:translate-x-1"
          aria-hidden="true"
          strokeWidth={1.8}
        />
      )}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(105deg, transparent 30%, rgba(255,255,255,0.14) 50%, transparent 70%)",
          animation: "shiny-sweep 2.5s infinite linear",
          willChange: "transform",
        }}
      />
    </MagneticButton>
  );
}
