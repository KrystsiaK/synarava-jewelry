/**
 * Glass ConflictResolver view — vivid sync-window presentation.
 */

import type { ConflictResolverView } from "@/components/synarava-cms/conflict-resolver-view";
import { GlassConflictResolverView } from "@/components/synarava-cms/views/glass/glass-conflict-resolver-view";
import {
  GlassBusyOverlay,
  GlassConfirmDialog,
  GlassConfirmFooter,
  GlassDialog,
  GlassEntityHeader,
  GlassFieldCard,
  GlassFooter,
  GlassLocaleMark,
  GlassNote,
  GlassValueRow,
} from "@/components/synarava-cms/views/glass/parts";

export {
  GlassConflictResolverView,
  GlassBusyOverlay,
  GlassConfirmDialog,
  GlassConfirmFooter,
  GlassDialog,
  GlassEntityHeader,
  GlassFieldCard,
  GlassFooter,
  GlassLocaleMark,
  GlassNote,
  GlassValueRow,
};

export const glassConflictResolverView = {
  Root: GlassConflictResolverView,
  Dialog: GlassDialog,
  EntityHeader: GlassEntityHeader,
  FieldCard: GlassFieldCard,
  ValueRow: GlassValueRow,
  Note: GlassNote,
  Footer: GlassFooter,
  ConfirmDialog: GlassConfirmDialog,
  ConfirmFooter: GlassConfirmFooter,
  BusyOverlay: GlassBusyOverlay,
  LocaleMark: GlassLocaleMark,
} satisfies ConflictResolverView;
