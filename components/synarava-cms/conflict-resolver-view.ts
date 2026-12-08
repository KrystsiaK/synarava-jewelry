/**
 * ConflictResolver view contract.
 *
 * A view is a set of presentational components with explicit props.
 * Views must not import from `app/`, `lib/shopify/`, or server actions —
 * only props (and synarava-cms / ui primitives). See
 * `components/synarava-cms/__tests__/views-isolation.guard.test.ts`.
 */

import type { ComponentType, ReactNode, Ref } from "react";

import type {
  ConflictApplyProgress,
  ConflictEntitySummary,
  ConflictPreviewEntry,
  ConflictPreviewModel,
  ConflictResolverAdapter,
} from "@/components/synarava-cms/conflict-resolver-shared";
import type {
  ConflictResolverActions,
  ConflictResolverModel,
} from "@/components/synarava-cms/conflict-resolver-hook";
import type { ConflictConfirmConsequence, ConflictConfirmEntity } from "@/components/synarava-cms/conflict-resolver-confirm";
import type { CatalogConflictDirection, CatalogConflictField } from "@/lib/shopify/catalog-conflict";

export type ConflictResolverViewRootProps = {
  model: ConflictResolverModel;
  actions: ConflictResolverActions;
};

export type ConflictDialogProps = {
  open: boolean;
  ariaLabel: string;
  applying: boolean;
  onClose: () => void;
  children: ReactNode;
};

export type ConflictEntityHeaderProps = {
  summary: ConflictConfirmEntity;
  entityNoun: string;
  /** Glass: show Affects the site / Shopify only legend. */
  showAffectsLegend?: boolean;
};

export type ConflictValueRowProps = {
  label: string;
  value: string;
  selected?: boolean;
  disabled?: boolean;
  onSelect?: () => void;
  chooseLabel?: string;
  previewUrl?: string | null;
};

export type ConflictFieldCardProps = {
  field: CatalogConflictField;
  selectedDirection: CatalogConflictDirection | undefined;
  busy: boolean;
  supportsWholeRecord: boolean;
  entityId?: string;
  entityNoun?: string;
  onToggle: (direction: CatalogConflictDirection) => void;
  onBlockedOffer?: (localeCode: string) => void;
};

export type ConflictNoteProps = {
  children: ReactNode;
  tone?: "muted" | "warning";
};

export type ConflictFooterProps = {
  applying: boolean;
  busy: boolean;
  selectedCount: number;
  selectableCount: number;
  onClose: () => void;
  onSelectAllShopify: () => void;
  onSelectAllOurs: () => void;
  onApply: () => void;
};

export type ConflictConfirmDialogProps = {
  preview: ConflictPreviewModel;
  entitiesById: Map<string, ConflictEntitySummary>;
  entityNoun: string;
  applying: boolean;
  resultMessage: string | null;
  onClose: () => void;
  onConfirm: (acknowledgeClears: boolean) => void;
  progress?: ConflictApplyProgress | null;
};

export type ConflictConfirmFooterProps = {
  directionSummary: string;
  hasClears: boolean;
  clearAckLabel: string;
  acknowledgeClears: boolean;
  onAcknowledgeChange: (checked: boolean) => void;
  applying: boolean;
  canConfirm: boolean;
  onClose: () => void;
  onConfirm: () => void;
  progress?: ConflictApplyProgress | null;
};

export type ConflictBusyOverlayProps = {
  label: string;
  mode: "toast" | "blocking";
};

export type ConflictLocaleMarkProps = {
  field: CatalogConflictField;
};

export type ConflictConfirmChangeRowProps = {
  entry: ConflictPreviewEntry;
  entity: ConflictEntitySummary | undefined;
  entityNoun: string;
};

export type ConflictConfirmConsequenceTone = ConflictConfirmConsequence;

/**
 * Named presentational pieces a ConflictResolver view must provide.
 * Implementations live under `components/synarava-cms/views/<name>/`.
 */
export type ConflictResolverView = {
  Root: ComponentType<ConflictResolverViewRootProps>;
  Dialog: ComponentType<ConflictDialogProps>;
  EntityHeader: ComponentType<ConflictEntityHeaderProps>;
  FieldCard: ComponentType<ConflictFieldCardProps>;
  ValueRow: ComponentType<ConflictValueRowProps>;
  Note: ComponentType<ConflictNoteProps>;
  Footer: ComponentType<ConflictFooterProps>;
  ConfirmDialog: ComponentType<ConflictConfirmDialogProps>;
  ConfirmFooter: ComponentType<ConflictConfirmFooterProps>;
  BusyOverlay: ComponentType<ConflictBusyOverlayProps>;
  LocaleMark: ComponentType<ConflictLocaleMarkProps>;
};

export type ConflictResolverViewAdapterMeta = Pick<
  ConflictResolverAdapter,
  "entityNoun" | "entityNounPlural" | "ariaLabel"
>;

export type ConflictEntityArticleProps = {
  entityId: string;
  focused: boolean;
  articleRef?: Ref<HTMLElement>;
  children: ReactNode;
};
