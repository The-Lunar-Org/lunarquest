import type { PlatformOS } from "./types";

export type ShortcutId =
  | "commandPalette"
  | "settings"
  | "larpStudio"
  | "view1"
  | "view2"
  | "view3"
  | "view4"
  | "view5"
  | "view6"
  | "view7";

interface ShortcutDefinition {
  keys: { macos: string[]; windows: string[]; linux: string[] };
  label: string;
}

const DEFINITIONS: Record<ShortcutId, ShortcutDefinition> = {
  commandPalette: {
    keys: { macos: ["⌘", "K"], windows: ["Ctrl", "K"], linux: ["Ctrl", "K"] },
    label: "Command palette",
  },
  settings: {
    keys: { macos: ["⌘", ","], windows: ["Ctrl", ","], linux: ["Ctrl", ","] },
    label: "Settings",
  },
  larpStudio: {
    keys: { macos: ["⌘", "⇧", "L"], windows: ["Ctrl", "Shift", "L"], linux: ["Ctrl", "Shift", "L"] },
    label: "LARP Studio",
  },
  view1: {
    keys: { macos: ["⌘", "1"], windows: ["Ctrl", "1"], linux: ["Ctrl", "1"] },
    label: "Quests",
  },
  view2: {
    keys: { macos: ["⌘", "2"], windows: ["Ctrl", "2"], linux: ["Ctrl", "2"] },
    label: "Video Quests",
  },
  view3: {
    keys: { macos: ["⌘", "3"], windows: ["Ctrl", "3"], linux: ["Ctrl", "3"] },
    label: "LARP Studio",
  },
  view4: {
    keys: { macos: ["⌘", "4"], windows: ["Ctrl", "4"], linux: ["Ctrl", "4"] },
    label: "Runners",
  },
  view5: {
    keys: { macos: ["⌘", "5"], windows: ["Ctrl", "5"], linux: ["Ctrl", "5"] },
    label: "Leaderboard",
  },
  view6: {
    keys: { macos: ["⌘", "6"], windows: ["Ctrl", "6"], linux: ["Ctrl", "6"] },
    label: "Diagnostics",
  },
  view7: {
    keys: { macos: ["⌘", "7"], windows: ["Ctrl", "7"], linux: ["Ctrl", "7"] },
    label: "Setup guide",
  },
};

export function isMacLike(os: PlatformOS): boolean {
  return os === "macos";
}

export function getShortcutKeys(id: ShortcutId, os: PlatformOS): string[] {
  return DEFINITIONS[id].keys[os];
}

export function getShortcutLabel(id: ShortcutId): string {
  return DEFINITIONS[id].label;
}

export function formatShortcut(id: ShortcutId, os: PlatformOS): string {
  return getShortcutKeys(id, os).join(os === "macos" ? "" : " + ");
}
