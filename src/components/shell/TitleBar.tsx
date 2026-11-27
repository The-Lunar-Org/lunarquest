import React from "react";
import { Search } from "lucide-react";
import { VIEW_MAP } from "../../app/views";
import { usePlatform } from "../../platform/PlatformProvider";
import { toggleMaximizeWindow } from "../../platform/nativeWindow";
import type { ViewId } from "../../types";
import { Kbd } from "../ui/Kbd";
import { LunarMark } from "../brand/LunarMark";
import { WindowControls } from "./WindowControls";

interface TitleBarProps {
  activeView: ViewId;
  onOpenPalette: () => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({ activeView, onOpenPalette }) => {
  const { actualOs, os, chromeMode } = usePlatform();
  const view = VIEW_MAP[activeView];
  const showCustomControls = chromeMode === "custom";

  if (chromeMode === "native" && actualOs === "linux") return null;

  const openPalette = (
    <button
      type="button"
      onClick={onOpenPalette}
      className="no-drag flex h-6 items-center gap-2 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2 text-[10.5px] text-[var(--text-tertiary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-secondary)]"
      aria-label="Open command palette"
    >
      <Search className="h-3 w-3" />
      <span className="hidden sm:inline">Command</span>
      <Kbd shortcut="commandPalette" />
    </button>
  );

  return (
    <header
      data-tauri-drag-region
      className="titlebar window-drag-region relative flex shrink-0 items-center border-b border-[var(--border-subtle)] px-2.5"
      onDoubleClick={(event) => {
        if ((event.target as HTMLElement).closest("button, a, input")) return;
        // On macOS, AppKit handles double-clicking the titlebar/drag region natively (zoom/fill).
        // Triggering toggleMaximizeWindow from the webview produces an instant double-toggle bounce.
        if (actualOs === "macos") return;
        void toggleMaximizeWindow();
      }}
    >
      {os === "macos" ? (
        <>
          <div className="flex min-w-0 items-center gap-3">
            {showCustomControls ? (
              <WindowControls variant="macos" className="mr-1" />
            ) : (
              <div style={{ width: 80 }} aria-hidden="true" />
            )}
          </div>
          <div
            data-tauri-drag-region
            className="pointer-events-none absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 text-[11.5px] text-[var(--text-secondary)]"
          >
            <view.icon className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>{view.label}</span>
          </div>
          <div className="ml-auto flex items-center gap-2">{openPalette}</div>
        </>
      ) : os === "windows" ? (
        <>
          <div data-tauri-drag-region className="flex min-w-0 items-center gap-2">
            <LunarMark size={15} className="text-[var(--accent)]" />
            <span className="truncate text-[10.5px] font-medium text-[var(--text-primary)]">{view.label}</span>
          </div>
          <div className="ml-auto flex h-full items-center">
            <div className="pr-2">{openPalette}</div>
            {showCustomControls && <WindowControls variant="windows" className="-mr-2.5" />}
          </div>
        </>
      ) : (
        <>
          <div data-tauri-drag-region className="flex min-w-0 items-center gap-2 pl-1">
            <view.icon className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span className="truncate text-[11.5px] font-medium text-[var(--text-primary)]">{view.label}</span>
          </div>
          <div className="ml-auto flex h-full items-center">
            <div className="pr-2">{openPalette}</div>
            {showCustomControls && <WindowControls variant="linux" />}
          </div>
        </>
      )}
    </header>
  );
};
