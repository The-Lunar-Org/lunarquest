import React, { useEffect, useRef, useState } from "react";
import {
  ArrowDownCircle,
  HelpCircle,
  History,
  LifeBuoy,
  Search,
  Settings2,
} from "lucide-react";
import { VIEWS } from "../../app/views";
import { useAppVersion } from "../../lib/appVersion";
import { isFeatureDisabled, type ComplianceFeature } from "../../lib/compliance";
import { useSlidingIndicator } from "../../lib/useSlidingIndicator";
import { usePlatform } from "../../platform/PlatformProvider";
import { formatShortcut } from "../../platform/shortcuts";
import type { ViewId } from "../../types";
import { LunarMark } from "../brand/LunarMark";
import { Kbd } from "../ui/Kbd";

interface SidebarProps {
  activeView: ViewId;
  onNavigate: (view: ViewId) => void;
  onOpenPalette: () => void;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
  onOpenChangelog: () => void;
  onOpenSupport: () => void;
  /** Number of live runner sessions; drives the active mini-pill. */
  activeSessionCount: number;
  /** Display name of for the first active session (runner or IPC fallback). */
  activeSessionLabel?: string | null;
  /** Views hidden by the remote runtime config. */
  hiddenViews?: ViewId[];
  /** True while the updater has a release available for for it. */
  updateReady: boolean;
  /** Version string of the pending release, e.g. "1.8.1". */
  updateVersion?: string | null;
  /** Update feed selected in settings; drives the BETA chip next to the version pill. */
  releaseChannel?: "stable" | "beta";
  onOpenUpdate: () => void;
}

const VIEW_FEATURE: Partial<Record<ViewId, ComplianceFeature>> = {
  video: "video_quests",
  larp: "larp_studio",
  runners: "runners",
  diagnostics: "diagnostics",
};

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onNavigate,
  onOpenPalette,
  onOpenSettings,
  onOpenHelp,
  onOpenChangelog,
  onOpenSupport,
  activeSessionCount,
  activeSessionLabel,
  hiddenViews = [],
  updateReady,
  updateVersion,
  releaseChannel = "stable",
  onOpenUpdate,
}) => {
  const { os } = usePlatform();
  const appVersion = useAppVersion();
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const navRef = useRef<HTMLElement>(null);
  const activeIndicator = useSlidingIndicator(navRef, activeView);
  const hidden = new Set(hiddenViews);
  const visibleViews = VIEWS.filter((view) => {
    if (hidden.has(view.id)) return false;
    const feature = VIEW_FEATURE[view.id];
    return !feature || !isFeatureDisabled(feature);
  });
  const [focusIndex, setFocusIndex] = useState(() =>
    visibleViews.findIndex((view) => view.id === activeView)
  );

  useEffect(() => {
    setFocusIndex(visibleViews.findIndex((view) => view.id === activeView));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeView, visibleViews.map((view) => view.id).join(",")]);

  const focusView = (index: number) => {
    if (visibleViews.length === 0) return;
    const next = (index + visibleViews.length) % visibleViews.length;
    setFocusIndex(next);
    refs.current[next]?.focus();
  };

  return (
    <aside className="sidebar" aria-label="Application navigation">
      <div
        data-tauri-drag-region
        className="window-drag-region flex h-[60px] shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-3.5"
      >
        <div className="pointer-events-none flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border border-[var(--accent-line)] bg-[var(--surface-sunken)]">
            <LunarMark size={22} className="block text-[var(--accent)]" />
          </span>
          <span className="whitespace-nowrap text-[14px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            LunarQuest
          </span>
        </div>
        <span className="no-drag flex shrink-0 items-center gap-1">
          <span className="rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-1.5 py-0.5 font-mono text-[9px] tabular-nums text-[var(--text-tertiary)]">
            v{appVersion}
          </span>
          {releaseChannel === "beta" && (
            <span
              className="rounded border border-[var(--border-strong)] bg-[var(--surface-active)] px-1 py-0.5 font-mono text-[8px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]"
              title="Public beta update channel"
            >
              Beta
            </span>
          )}
        </span>
      </div>

      <div className="p-2 pb-0">
        <button
          type="button"
          onClick={onOpenPalette}
          className="flex h-[var(--control-height)] w-full items-center gap-2 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2.5 text-left text-[11px] text-[var(--text-tertiary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-secondary)]"
        >
          <Search className="h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 flex-1 truncate">Search...</span>
          <Kbd shortcut="commandPalette" />
        </button>
      </div>

      {activeSessionCount > 0 && (
        <button
          type="button"
          onClick={() => onNavigate("catalog")}
          className="runner-pill"
          title={
            activeSessionLabel
              ? `${activeSessionCount} active session${activeSessionCount === 1 ? "" : "s"}`
              : undefined
          }
        >
          <span className="live-dot h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--success)]" />
          <span className="min-w-0 flex-1 truncate text-[11px] font-medium">
            {activeSessionLabel ?? `${activeSessionCount} sessions`}
          </span>
          {activeSessionCount > 1 && (
            <span className="shrink-0 font-mono text-[9px] text-[var(--text-tertiary)]">
              +{activeSessionCount - 1}
            </span>
          )}
        </button>
      )}

      <nav
        ref={navRef}
        className="sidebar-nav"
        role="navigation"
        aria-label="Primary"
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            focusView(focusIndex + 1);
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            focusView(focusIndex - 1);
          } else if (event.key === "Home") {
            event.preventDefault();
            focusView(0);
          } else if (event.key === "End") {
            event.preventDefault();
            focusView(visibleViews.length - 1);
          }
        }}
      >
        {activeIndicator && (
          <span
            aria-hidden="true"
            className="sidebar-active-pill"
            style={{
              top: activeIndicator.top,
              left: activeIndicator.left,
              width: activeIndicator.width,
              height: activeIndicator.height,
            }}
          />
        )}
        {visibleViews.map((view, index) => (
          <button
            key={view.id}
            ref={(element) => {
              refs.current[index] = element;
            }}
            type="button"
            tabIndex={index === focusIndex ? 0 : -1}
            data-active={activeView === view.id}
            aria-current={activeView === view.id ? "page" : undefined}
            className="sidebar-item"
            onClick={() => onNavigate(view.id)}
            onFocus={() => setFocusIndex(index)}
          >
            <view.icon className="h-4 w-4 shrink-0" />
            <span className="min-w-0 flex-1 truncate">{view.label}</span>
            {view.shortcut && (
              <span className="font-mono text-[9px] text-[var(--text-tertiary)]">
                {formatShortcut(view.shortcut, os)}
              </span>
            )}
          </button>
        ))}
      </nav>

      {updateReady && (
        <button
          type="button"
          onClick={onOpenUpdate}
          className="update-ready-badge w-[calc(100%-16px)]"
          title="A new LunarQuest release is ready to install"
        >
          <ArrowDownCircle className="h-3 w-3 shrink-0" />
          <span className="min-w-0 flex-1 truncate">Update Ready</span>
          {updateVersion && (
            <span className="shrink-0 opacity-75">v{updateVersion}</span>
          )}
        </button>
      )}

      <div className="shrink-0 border-t border-[var(--border-subtle)] p-2">
        <button type="button" className="sidebar-item" onClick={onOpenSettings}>
          <Settings2 className="h-4 w-4" />
          <span className="min-w-0 flex-1 truncate">Settings</span>
          <span className="font-mono text-[9px] text-[var(--text-tertiary)]">
            {formatShortcut("settings", os)}
          </span>
        </button>
        <button type="button" className="sidebar-item" onClick={onOpenHelp}>
          <HelpCircle className="h-4 w-4" />
          <span className="min-w-0 flex-1 truncate">Onboarding &amp; ToS</span>
        </button>
        <button type="button" className="sidebar-item" onClick={onOpenChangelog}>
          <History className="h-4 w-4" />
          <span className="min-w-0 flex-1 truncate">Changelog</span>
          <span className="font-mono text-[9px] text-[var(--text-tertiary)]">v{appVersion}</span>
        </button>
        <button type="button" className="sidebar-item" onClick={onOpenSupport}>
          <LifeBuoy className="h-4 w-4" />
          <span className="min-w-0 flex-1 truncate">Support</span>
        </button>
      </div>
    </aside>
  );
};
