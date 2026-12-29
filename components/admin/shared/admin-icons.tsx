"use client";

import type { Icon, IconWeight } from "@phosphor-icons/react";
import {
  Archive,
  ArrowCounterClockwise,
  ArrowsLeftRight,
  CaretDown,
  CaretUp,
  CheckCircle,
  Clock,
  DotsSixVertical,
  Eye,
  EyeSlash,
  Faders,
  Info,
  MagnifyingGlass,
  Plus,
  ShoppingBagOpen,
  SortDescending,
  Stack,
  Tag,
  Translate,
  Trash,
  Warning,
  X,
} from "@phosphor-icons/react";

type AdminIconSpec = {
  Icon: Icon;
  weight: IconWeight;
};

const ADMIN_ICONS = {
  info: { Icon: Info, weight: "fill" },
  eyeSlash: { Icon: EyeSlash, weight: "fill" },
  eye: { Icon: Eye, weight: "fill" },
  archive: { Icon: Archive, weight: "fill" },
  trash: { Icon: Trash, weight: "fill" },
  shoppingBagOpen: { Icon: ShoppingBagOpen, weight: "fill" },
  faders: { Icon: Faders, weight: "fill" },
  tag: { Icon: Tag, weight: "fill" },
  stack: { Icon: Stack, weight: "fill" },
  checkCircle: { Icon: CheckCircle, weight: "fill" },
  clock: { Icon: Clock, weight: "fill" },
  warning: { Icon: Warning, weight: "fill" },
  arrowCounterClockwise: { Icon: ArrowCounterClockwise, weight: "bold" },
  arrowsLeftRight: { Icon: ArrowsLeftRight, weight: "bold" },
  magnifyingGlass: { Icon: MagnifyingGlass, weight: "bold" },
  sortDescending: { Icon: SortDescending, weight: "bold" },
  translate: { Icon: Translate, weight: "bold" },
  plus: { Icon: Plus, weight: "bold" },
  x: { Icon: X, weight: "bold" },
  dotsSixVertical: { Icon: DotsSixVertical, weight: "bold" },
  caretUp: { Icon: CaretUp, weight: "bold" },
  caretDown: { Icon: CaretDown, weight: "bold" },
} as const satisfies Record<string, AdminIconSpec>;

export type AdminIconName = keyof typeof ADMIN_ICONS;

export function AdminIcon({
  name,
  size = 21,
}: {
  name: AdminIconName;
  size?: number;
}) {
  const { Icon, weight } = ADMIN_ICONS[name];
  return <Icon weight={weight} size={size} aria-hidden="true" />;
}
