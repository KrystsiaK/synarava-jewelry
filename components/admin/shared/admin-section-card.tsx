import type { ReactNode } from "react";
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
  ...heading
}: AdminSectionCardProps) {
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
