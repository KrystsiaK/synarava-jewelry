"use client";

import { useId, useState, type ReactNode } from "react";
import { CaretDown } from "@phosphor-icons/react";
import type { LucideIcon } from "lucide-react";

import { AdminHelp } from "@/components/admin/shared/admin-help";
import { cn } from "@/lib/ui";

export type AdminSectionCardProps = {
  icon: LucideIcon;
  title: string;
  /** Section explanation behind the blue "i". */
  help?: ReactNode;
  /** Small text after the title: who owns the fields, counters. When set, fields inside drop their own owner tag. */
  owner?: ReactNode;
  /** Buttons at the right edge of the header. */
  actions?: ReactNode;
  className?: string;
  "data-component"?: string;
  children?: ReactNode;
  /** When true, the card can open and close. Closed fields stay mounted for FormData. */
  collapsible?: boolean;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** One line under the title while the card is closed. */
  summary?: ReactNode;
  /** Header slot, typically a section on/off switch. Clicks here do not toggle the card. */
  switchSlot?: ReactNode;
  /** Dims the icon tile and title when the section is hidden on the site. */
  off?: boolean;
};

/** Icon, title, help and owner on one line. Used by the card and above multi-card tabs. */
export function AdminSectionHeading({
  icon: Icon,
  title,
  help,
  owner,
  actions,
}: Pick<AdminSectionCardProps, "icon" | "title" | "help" | "owner" | "actions">) {
  return (
    <header className="adm-section-card__header">
      <span className="adm-section-card__icon" aria-hidden="true"><Icon size={17} strokeWidth={1.8} /></span>
      <h2 className="adm-section-card__title">{title}</h2>
      {help ? <AdminHelp label={`About ${title}`}>{help}</AdminHelp> : null}
      {owner ? <span className="adm-section-card__owner">{owner}</span> : null}
      {actions ? <div className="adm-section-card__actions">{actions}</div> : null}
    </header>
  );
}

/** One titled block of an editor. */
export function AdminSectionCard({
  className,
  children,
  "data-component": dataComponent = "AdminSectionCard",
  collapsible = false,
  defaultOpen = false,
  open: openProp,
  onOpenChange,
  summary,
  switchSlot,
  off = false,
  ...heading
}: AdminSectionCardProps) {
  const isControlled = openProp !== undefined;
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const open = collapsible ? (isControlled ? openProp : uncontrolledOpen) : true;
  const reactId = useId();
  const panelId = `${reactId}-panel`;

  function toggle() {
    const next = !open;
    if (!isControlled) setUncontrolledOpen(next);
    onOpenChange?.(next);
  }

  if (!collapsible) {
    return (
      <section
        data-component={dataComponent}
        data-owned={heading.owner ? "true" : undefined}
        className={cn("adm-section-card", className)}
      >
        <AdminSectionHeading {...heading} />
        {children}
      </section>
    );
  }

  return (
    <section
      data-component={dataComponent}
      data-owned={heading.owner ? "true" : undefined}
      data-open={open ? "true" : "false"}
      data-off={off ? "true" : undefined}
      className={cn("adm-section-card adm-section-card--collapse", className)}
    >
      <header className="adm-section-card__header">
        <span className="adm-section-card__icon" aria-hidden="true">
          <heading.icon size={17} strokeWidth={1.8} />
        </span>
        <div className="adm-section-card__copy">
          <h2 className="adm-section-card__title">{heading.title}</h2>
          {summary && !open ? <p className="adm-section-card__summary">{summary}</p> : null}
        </div>
        {heading.help ? <AdminHelp label={`About ${heading.title}`}>{heading.help}</AdminHelp> : null}
        {switchSlot ? <div className="adm-section-card__switch">{switchSlot}</div> : null}
        {heading.actions ? <div className="adm-section-card__actions">{heading.actions}</div> : null}
        <button
          type="button"
          className="adm-section-card__caret"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={heading.title}
          onClick={toggle}
        >
          <CaretDown weight="bold" size={18} aria-hidden="true" />
        </button>
      </header>
      <div
        id={panelId}
        className="adm-section-card__panel"
        aria-hidden={open ? undefined : true}
      >
        <div className="adm-section-card__clip">
          <div className="adm-section-card__body">{children}</div>
        </div>
      </div>
    </section>
  );
}
