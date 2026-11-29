import React, { useState } from "react";
import {
  ArrowDownCircle,
  HelpCircle,
  History,
  LifeBuoy,
  Search,
  Settings2,
  Sparkles,
  X,
} from "lucide-react";
import { VIEWS, VIEW_MAP } from "../../app/views";
import { useAppVersion } from "../../lib/appVersion";
import { isFeatureDisabled, type ComplianceFeature } from "../../lib/compliance";
import { usePlatform } from "../../platform/PlatformProvider";
import { formatShortcut } from "../../platform/shortcuts";
import { toggleMaximizeWindow } from "../../platform/nativeWindow";
import type { ViewId } from "../../types";
import type { AppShellProps } from "./AppShell";
import { LunarMark } from "../brand/LunarMark";
import { Kbd } from "../ui/Kbd";
import { StatusBar } from "./StatusBar";
import { WindowControls } from "./WindowControls";

const VIEW_FEATURE: Partial<Record<ViewId, ComplianceFeature>> = {
  video: "video_quests",
  larp: "larp_studio",
  runners: "runners",
  diagnostics: "diagnostics",
};

/**
 * Orbit — the optional beta shell.
 *
 * Classic remains the default. Orbit only changes the frame (rail, top strip,
 * command dock) and keeps the exact same view components, settings and data
 * paths, so every feature remains available while the layout is evaluated.
 */
export const OrbitShell: React.FC<AppShellProps> = ({
  activeView,
  onNavigate,
  onOpenPalette,
  onOpenSettings,
  onOpenHelp,
  onOpenChangelog,
  onOpenUpdate,
  onOpenSupport,
  sessionRail,
  notice,
  hiddenViews,
  activeCount,
  activeSessionLabel,
  updateReady,
  updateVersion,
  releaseChannel = "stable",
  ipcConnected,
  discordRunning,
  clientLabel,
  arpcActive,
  children,
}) => {
  const { actualOs, os, chromeMode, setLayout } = usePlatform();
  const appVersion = useAppVersion();
  const [noticeDismissed, setNoticeDismissed] = useState(false);
  const showCustomControls = chromeMode === "custom";
  const view = VIEW_MAP[activeView];
  const hidden = new Set(hiddenViews ?? []);
  const visibleViews = VIEWS.filter((entry) => {
    if (hidden.has(entry.id)) return false;
    const feature = VIEW_FEATURE[entry.id];
    return !feature || !isFeatureDisabled(feature);
  });

  const shortcuts = (id: (typeof visibleViews)[number]["shortcut"]) => (id ? formatShortcut(id, os) : "");

  return (
    <div className="app-shell orbit-shell">
      <a href="#main-workspace" className="skip-link">
        Skip to main content
      </a>

      <header
        className={`orbit-top${showCustomControls ? " orbit-top--controls" : ""}`}
        data-tauri-drag-region
        onDoubleClick={(event) => {
          if ((event.target as HTMLElement).closest("button, a, input")) return;
          if (actualOs === "macos") return;
          void toggleMaximizeWindow();
        }}
      >
        <div className="orbit-top-left">
          {os === "macos" && showCustomControls && <WindowControls variant="macos" />}
          {os === "macos" && !showCustomControls && (
            <span className="orbit-traffic-spacer" aria-hidden="true" />
          )}
          <button
            type="button"
            className="orbit-wordmark no-drag"
            onClick={() => onNavigate("catalog")}
            title="LunarQuest"
          >
            <LunarMark size={16} className="text-[var(--accent)]" />
            <span>LunarQuest</span>
            <span className="orbit-version">v{appVersion}</span>
          </button>
          <span className="orbit-view-label">{view?.label ?? "Quests"}</span>
          <span className="orbit-beta-chip">Beta layout</span>
          {releaseChannel === "beta" && <span className="orbit-channel-chip">Beta channel</span>}
        </div>

        <div className="orbit-top-right">
          <button
            type="button"
            className="orbit-command no-drag"
            onClick={onOpenPalette}
            aria-label="Open command palette"
          >
            <Search className="h-3.5 w-3.5" />
            <span>Search</span>
            <Kbd shortcut="commandPalette" />
          </button>
          <button
            type="button"
            className="orbit-icon-btn no-drag"
            onClick={onOpenSettings}
            aria-label="Settings"
            title="Settings"
          >
            <Settings2 className="h-4 w-4" />
          </button>
          {os !== "macos" && showCustomControls && (
            <WindowControls variant={os === "windows" ? "windows" : "linux"} />
          )}
        </div>
      </header>

      <div className="orbit-body">
        <aside className="orbit-rail" aria-label="Application navigation">
          <button
            type="button"
            className="orbit-rail-logo"
            onClick={() => onNavigate("catalog")}
            aria-label="LunarQuest"
            title="LunarQuest"
          >
            <LunarMark size={18} />
          </button>
          <span className="orbit-rail-sep" aria-hidden="true" />

          {activeCount > 0 && (
            <span
              className="orbit-live-pill"
              title={
                activeSessionLabel
                  ? `${activeCount} active session${activeCount === 1 ? "" : "s"} · ${activeSessionLabel}`
                  : `${activeCount} active session${activeCount === 1 ? "" : "s"}`
              }
            >
              <span className="orbit-live-dot" aria-hidden="true" />
              {activeCount}
            </span>
          )}

          {visibleViews.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className="orbit-rail-btn"
              data-active={activeView === entry.id}
              aria-current={activeView === entry.id ? "page" : undefined}
              aria-label={entry.label}
              title={entry.label}
              onClick={() => onNavigate(entry.id)}
            >
              <entry.icon className="h-[17px] w-[17px]" />
              {entry.id === "catalog" && activeCount > 0 && (
                <span className="orbit-rail-dot" aria-hidden="true" />
              )}
              <span className="orbit-tip">
                {entry.label}
                {entry.shortcut && <em>{shortcuts(entry.shortcut)}</em>}
              </span>
            </button>
          ))}

          <span className="orbit-rail-grow" aria-hidden="true" />
          <span className="orbit-rail-sep" aria-hidden="true" />

          {updateReady && (
            <button
              type="button"
              className="orbit-rail-btn orbit-rail-update"
              onClick={onOpenUpdate}
              aria-label="Update ready"
              title="Update ready"
            >
              <ArrowDownCircle className="h-[17px] w-[17px]" />
              <span className="orbit-tip">
                Update ready
                {updateVersion ? <em>v{updateVersion}</em> : null}
              </span>
            </button>
          )}

          <button
            type="button"
            className="orbit-rail-btn"
            onClick={onOpenSettings}
            aria-label="Settings"
            title="Settings"
          >
            <Settings2 className="h-[17px] w-[17px]" />
            <span className="orbit-tip">
              Settings
              <em>{formatShortcut("settings", os)}</em>
            </span>
          </button>
          <button
            type="button"
            className="orbit-rail-btn"
            onClick={onOpenHelp}
            aria-label="Onboarding and terms"
            title="Onboarding & ToS"
          >
            <HelpCircle className="h-[17px] w-[17px]" />
            <span className="orbit-tip">Onboarding &amp; ToS</span>
          </button>
          <button
            type="button"
            className="orbit-rail-btn"
            onClick={onOpenChangelog}
            aria-label="Changelog"
            title="Changelog"
          >
            <History className="h-[17px] w-[17px]" />
            <span className="orbit-tip">
              Changelog
              <em>v{appVersion}</em>
            </span>
          </button>
          <button
            type="button"
            className="orbit-rail-btn"
            onClick={onOpenSupport}
            aria-label="Support"
            title="Support"
          >
            <LifeBuoy className="h-[17px] w-[17px]" />
            <span className="orbit-tip">Support</span>
          </button>
        </aside>

        <section className="workspace orbit-workspace" aria-label="Workspace">
          {sessionRail}

          <main id="main-workspace" className="workspace-scroll orbit-scroll" tabIndex={-1}>
            <div className="content-pad">
              {!noticeDismissed && (
                <div className="orbit-beta-banner" role="status">
                  <span className="orbit-beta-icon" aria-hidden="true">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <div className="orbit-beta-copy">
                    <b>Orbit is in beta.</b> Some screens are still being ported. Switch back to
                    Classic anytime in Appearance.
                  </div>
                  <div className="orbit-beta-actions">
                    <button type="button" className="orbit-beta-btn" onClick={onOpenSettings}>
                      Appearance
                    </button>
                    <button
                      type="button"
                      className="orbit-beta-btn orbit-beta-btn-subtle"
                      onClick={() => setLayout("classic")}
                    >
                      Use Classic
                    </button>
                    <button
                      type="button"
                      className="orbit-beta-dismiss"
                      aria-label="Dismiss beta notice"
                      onClick={() => setNoticeDismissed(true)}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
              {notice}
              <div key={activeView} className="view-enter" data-orbit-view={activeView}>
                {children}
              </div>
            </div>
          </main>

          <div className="orbit-dock-wrap">
            <div className="orbit-dock">
              <button
                type="button"
                className="orbit-dock-search"
                onClick={onOpenPalette}
                aria-label="Search or jump anywhere"
              >
                <Search className="h-4 w-4" />
                <span>Search or jump anywhere…</span>
                <Kbd shortcut="commandPalette" />
              </button>
              <button
                type="button"
                className="orbit-dock-action"
                onClick={() => onNavigate("larp")}
                title="Open LARP Studio"
                aria-label="Open LARP Studio"
              >
                <Sparkles className="h-4 w-4" />
              </button>
            </div>
          </div>

          <StatusBar
            activeCount={activeCount}
            ipcConnected={ipcConnected}
            discordRunning={discordRunning}
            clientLabel={clientLabel}
            arpcActive={arpcActive}
            onOpenSettings={onOpenSettings}
          />
        </section>
      </div>
    </div>
  );
};
