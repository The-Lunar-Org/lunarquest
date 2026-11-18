import {
  Activity,
  Film,
  Laptop,
  Radio,
  Sparkles,
  Terminal,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import type { ShortcutId } from "../platform/shortcuts";
import type { ViewId } from "../types";

export interface ViewDefinition {
  id: ViewId;
  label: string;
  shortLabel: string;
  description: string;
  icon: LucideIcon;
  shortcut: ShortcutId;
}

export const VIEWS: ViewDefinition[] = [
  {
    id: "catalog",
    label: "Quests",
    shortLabel: "Quests",
    description: "Browse games and launch quest sessions.",
    icon: Laptop,
    shortcut: "view1",
  },
  {
    id: "video",
    label: "Video Quests",
    shortLabel: "Video",
    description: "Background playback setup for Discord video quests.",
    icon: Film,
    shortcut: "view2",
  },
  {
    id: "ipc",
    label: "Direct IPC",
    shortLabel: "IPC",
    description: "Write Rich Presence activity to the local Discord client.",
    icon: Radio,
    shortcut: "view3",
  },
  {
    id: "larp",
    label: "LARP Studio",
    shortLabel: "LARP",
    description: "Custom Rich Presence studio with live profile preview.",
    icon: Sparkles,
    shortcut: "larpStudio",
  },
  {
    id: "leaderboard",
    label: "Leaderboard",
    shortLabel: "Board",
    description: "Community totals, or your local vault when offline.",
    icon: Trophy,
    shortcut: "view4",
  },
  {
    id: "runners",
    label: "Runners",
    shortLabel: "Runners",
    description: "Runner binaries and platform architecture.",
    icon: Terminal,
    shortcut: "view5",
  },
  {
    id: "diagnostics",
    label: "Diagnostics",
    shortLabel: "Stats",
    description: "Host, Discord, and IPC inspection.",
    icon: Activity,
    shortcut: "view6",
  },
];

export const VIEW_GROUPS = [
  { label: "Library", ids: ["catalog", "video"] as ViewId[] },
  { label: "Discord", ids: ["ipc", "larp", "leaderboard"] as ViewId[] },
  { label: "System", ids: ["runners", "diagnostics"] as ViewId[] },
];

export const VIEW_MAP: Record<ViewId, ViewDefinition> = Object.fromEntries(
  VIEWS.map((view) => [view.id, view])
) as Record<ViewId, ViewDefinition>;

export const VIEW_IDS = VIEWS.map((view) => view.id);

const VIEW_ID = new Set<string>(VIEW_IDS);

export function isViewId(value: string): value is ViewId {
  return VIEW_ID.has(value);
}
