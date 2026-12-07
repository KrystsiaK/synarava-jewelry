/**
 * Classic ConflictResolver view — default presentation implementing the view contract.
 */

import type { ConflictResolverView } from "@/components/synarava-cms/conflict-resolver-view";
import { ClassicConflictResolverView } from "@/components/synarava-cms/views/classic/classic-conflict-resolver-view";
import {
  ClassicBusyOverlay,
  ClassicConfirmDialog,
  ClassicConfirmFooter,
  ClassicDialog,
  ClassicEntityHeader,
  ClassicFieldCard,
  ClassicFooter,
  ClassicLocaleMark,
  ClassicNote,
  ClassicValueRow,
} from "@/components/synarava-cms/views/classic/parts";

export {
  ClassicConflictResolverView,
  ClassicBusyOverlay,
  ClassicConfirmDialog,
  ClassicConfirmFooter,
  ClassicDialog,
  ClassicEntityHeader,
  ClassicFieldCard,
  ClassicFooter,
  ClassicLocaleMark,
  ClassicNote,
  ClassicValueRow,
};

export const classicConflictResolverView = {
  Root: ClassicConflictResolverView,
  Dialog: ClassicDialog,
  EntityHeader: ClassicEntityHeader,
  FieldCard: ClassicFieldCard,
  ValueRow: ClassicValueRow,
  Note: ClassicNote,
  Footer: ClassicFooter,
  ConfirmDialog: ClassicConfirmDialog,
  ConfirmFooter: ClassicConfirmFooter,
  BusyOverlay: ClassicBusyOverlay,
  LocaleMark: ClassicLocaleMark,
} satisfies ConflictResolverView;
