/**
 * synarava-cms — shared Synarava admin form controls.
 *
 * Prefer importing from `@/components/synarava-cms`.
 * Implementation lives under `components/admin/shared/`; this module is the public API.
 *
 * Contract: docs/wiki/synarava-cms.md
 */

export {
  AdminFieldShell,
  fieldClass,
  useAdminFieldIds,
  type AdminFieldShellProps,
} from "@/components/admin/shared/admin-field-shell";

export {
  AdminTextControl,
  AdminTextField,
  type AdminTextControlProps,
  type AdminTextFieldProps,
} from "@/components/admin/shared/admin-text-field";

export {
  AdminReadonlyField,
  type AdminReadonlyFieldProps,
} from "@/components/admin/shared/admin-readonly-field";

export {
  AdminSelectControl,
  AdminSelectField,
  type AdminSelectControlProps,
  type AdminSelectFieldProps,
} from "@/components/admin/shared/admin-select-field";

export {
  AdminHrefControl,
  AdminHrefField,
  type AdminHrefControlProps,
  type AdminHrefFieldProps,
} from "@/components/admin/shared/admin-href-field";

export {
  AdminVideoControl,
  AdminVideoField,
  type AdminVideoControlProps,
  type AdminVideoFieldProps,
} from "@/components/admin/shared/admin-video-field";

export {
  AdminMediaField,
  type AdminMediaFieldProps,
} from "@/components/admin/shared/admin-media-field";

export {
  AdminCheckboxControl,
  AdminCheckboxField,
  type AdminCheckboxControlProps,
  type AdminCheckboxFieldProps,
} from "@/components/admin/shared/admin-checkbox-field";
export { AdminLongTextField, type AdminLongTextFieldProps } from "@/components/admin/shared/admin-long-text-field";
export { AdminRichTextField, type AdminRichTextFieldProps } from "@/components/admin/shared/admin-rich-text-field";

export {
  AdminCollapsiblePanel,
  type AdminCollapsiblePanelProps,
} from "@/components/admin/shared/admin-collapsible-panel";

export {
  AdminPanel,
  AdminPanelRoot,
  AdminPanelHeader,
  AdminPanelBody,
  type AdminPanelRootProps,
  type AdminPanelHeaderProps,
  type AdminPanelBodyProps,
} from "@/components/admin/shared/admin-panel";

export { AdminHelp } from "@/components/admin/shared/admin-help";

export {
  AdminHelpArticle,
  parseHelpBlocks,
  type AdminHelpArticleProps,
} from "@/components/admin/shared/admin-help-article";

export { AdminHelpIndex } from "@/components/admin/shared/admin-help-index";

export {
  AdminAlert,
  type AdminAlertProps,
  type AdminAlertTone,
} from "@/components/admin/shared/admin-alert";

export {
  AdminFieldError,
  AdminFieldWarning,
  AdminFormAlert,
  useAdminFormValidation,
  type AdminFieldErrors,
  type AdminFormValidation,
  type AdminValidationFieldProps,
} from "@/components/admin/shared/admin-form-validation";

export {
  AdminSectionTabs,
  type AdminSectionTabGroup,
  type AdminSectionTabItem,
  type AdminSectionTabsProps,
  type AdminSectionTabTone,
} from "@/components/admin/shared/admin-section-tabs";

export {
  AdminNavTree,
  type AdminNavTreeProps,
} from "@/components/admin/shared/admin-nav-tree";

export {
  buildAdminNavItems,
  syncDifferenceToNavHref,
  type AdminNavChildConfig,
  type AdminNavItemConfig,
  type AdminNavPageRef,
  type AdminNavSignal,
  type AdminNavSyncCounts,
  type AdminNavSyncEntityType,
} from "@/components/admin/shared/admin-nav-config";

export {
  AdminButton,
  type AdminButtonProps,
  type AdminButtonVariant,
} from "@/components/admin/shared/admin-button";

export {
  AdminIconButton,
  type AdminIconButtonProps,
  type AdminIconButtonTone,
} from "@/components/admin/shared/admin-icon-button";

export {
  AdminIcon,
  type AdminIconName,
} from "@/components/admin/shared/admin-icons";

export {
  CatalogRowActions,
  type CatalogRowAction,
} from "@/components/admin/shared/catalog-row-actions";

export {
  AdminSortChips,
  type AdminSortChipOption,
  type AdminSortChipsProps,
} from "@/components/admin/shared/admin-sort-chips";

export {
  AdminSignalChip,
  type AdminSignalChipProps,
  type AdminSignalTone,
} from "@/components/admin/shared/admin-signal-chip";

export {
  AdminEntityList,
  type AdminEntityListColumn,
} from "@/components/admin/shared/admin-entity-list";

export {
  AdminListWorkspace,
  AdminListWorkspaceRoot,
  AdminListWorkspaceHeader,
  AdminListWorkspaceFilters,
  AdminListWorkspaceBody,
  type AdminListWorkspaceRootProps,
  type AdminListWorkspaceHeaderProps,
  type AdminListWorkspaceFiltersProps,
  type AdminListWorkspaceBodyProps,
} from "@/components/admin/shared/admin-list-workspace";

export {
  AdminStatusBadge,
  workflowStatusTone,
  type AdminStatusBadgeProps,
  type AdminStatusBadgeTone,
  type AdminWorkflowStatus,
} from "@/components/admin/shared/admin-status-badge";

export {
  AdminOrderedList,
  AdminOrderedListItemActions,
  type AdminOrderedListItemControls,
  type AdminOrderedListProps,
} from "@/components/admin/shared/admin-ordered-list";

export {
  AdminMediaGallery,
  type AdminMediaGalleryItem,
  type AdminMediaGalleryProps,
} from "@/components/admin/shared/admin-media-gallery";

export {
  AdminMediaTiles,
  type AdminMediaTileItem,
  type AdminMediaTilesProps,
} from "@/components/admin/shared/admin-media-tiles";

export {
  OwnershipLabel,
  type AdminFieldOwner,
} from "@/components/admin/shared/ownership-label";

export { FieldLabel } from "@/components/admin/shared/field-label";

export { AdminModal, type AdminModalProps } from "@/components/admin/shared/admin-modal";

export { AdminImmediateFileButton } from "@/components/admin/shared/admin-immediate-file-button";

export { AdminConfirmModal } from "@/components/admin/shared/admin-confirm-modal";

export {
  AdminUnsavedBar,
  type AdminUnsavedBarProps,
} from "@/components/admin/shared/admin-unsaved-bar";

export {
  CatalogConflictStatus,
  CatalogConflictRowBadges,
} from "@/components/admin/shared/catalog-conflict-signals";

export {
  SyncConflictIndicator,
  formatSyncConflictLabel,
} from "@/components/admin/shared/sync-conflict-indicator";

export {
  ConflictResolver,
  ConflictRow,
  ConflictValueCell,
  ConflictLocaleMark,
  CONFLICT_DIRECTIONS,
  CONFLICT_DIRECTION_COPY,
  isWholeRecordField,
  type ConflictEntitySummary,
  type ConflictRowModel,
  type ConflictPreviewEntry,
  type ConflictPreviewModel,
  type ConflictApplyEntry,
  type ConflictApplyOutcome,
  type ConflictResolverAdapter,
} from "@/components/synarava-cms/conflict-resolver";

export {
  conflictEntityDetailFromIdentity,
  describeConflictConfirmChange,
  formatConfirmDirectionSummary,
  humanConflictEntityTitle,
  isTechnicalEntityId,
  resolveConflictEntitySummary,
  summarizeConfirmDirections,
  type ConflictConfirmChangeView,
  type ConflictConfirmConsequence,
} from "@/components/synarava-cms/conflict-resolver-confirm";

export {
  AdminSerpPreview,
  type AdminSerpPreviewProps,
} from "@/components/admin/shared/admin-serp-preview";

export {
  AdminSectionCard,
  AdminSectionHeading,
  type AdminSectionCardProps,
} from "@/components/admin/shared/admin-section-card";

export { AdminEditorShell } from "@/components/admin/shared/admin-editor-shell";
