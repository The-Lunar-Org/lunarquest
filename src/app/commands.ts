import type { LucideIcon } from "lucide-react";
import type { ShortcutId } from "../platform/shortcuts";

export type CommandGroup = "Navigate" | "Actions" | "Appearance" | "Help";

export interface AppCommand {
  id: string;
  title: string;
  detail?: string;
  group: CommandGroup;
  icon: LucideIcon;
  shortcut?: ShortcutId;
  keywords?: string[];
  run: () => void;
}
