"use client";

import type { Icon, IconWeight } from "@phosphor-icons/react";
import {
  Archive,
  ArrowCounterClockwise,
  ArrowRight,
  ArrowSquareOut,
  ArrowsClockwise,
  ArrowsLeftRight,
  CaretDown,
  CaretUp,
  CheckCircle,
  Clock,
  DotsSixVertical,
  Eye,
  EyeSlash,
  Faders,
  Files,
  FilmStrip,
  Gauge,
  HardDrives,
  Info,
  Layout,
  MagnifyingGlass,
  Megaphone,
  Plugs,
  Plus,
  Question,
  ShoppingBagOpen,
  SignOut,
  SortDescending,
  SquaresFour,
  Stack,
  Star,
  Tag,
  Translate,
  Trash,
  UserCircle,
  UserGear,
  Warning,
  WarningCircle,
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
  warningCircle: { Icon: WarningCircle, weight: "fill" },
  plugs: { Icon: Plugs, weight: "fill" },
  arrowsClockwise: { Icon: ArrowsClockwise, weight: "bold" },
  arrowRight: { Icon: ArrowRight, weight: "bold" },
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
  arrowSquareOut: { Icon: ArrowSquareOut, weight: "bold" },
  filmStrip: { Icon: FilmStrip, weight: "fill" },
  files: { Icon: Files, weight: "fill" },
  gauge: { Icon: Gauge, weight: "fill" },
  hardDrives: { Icon: HardDrives, weight: "fill" },
  layout: { Icon: Layout, weight: "fill" },
  megaphone: { Icon: Megaphone, weight: "fill" },
  question: { Icon: Question, weight: "fill" },
  signOut: { Icon: SignOut, weight: "bold" },
  squaresFour: { Icon: SquaresFour, weight: "fill" },
  star: { Icon: Star, weight: "fill" },
  userCircle: { Icon: UserCircle, weight: "fill" },
  userGear: { Icon: UserGear, weight: "fill" },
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
