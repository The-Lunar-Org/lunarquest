import React, { useLayoutEffect, type ReactNode } from "react";
import type { ViewId } from "../../types";
import { useWindowMaximized } from "../../platform/nativeWindow";
import { Sidebar } from "./Sidebar";
import { StatusBar } from "./StatusBar";
import { TitleBar } from "./TitleBar";
import { OrbitShell } from "./OrbitShell";
import { usePlatform } from "../../platform/PlatformProvider";

export interface AppShellProps {
  activeView: ViewId;
  onNavigate: (view: ViewId) => void;
  onOpenPalette: () => void;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
  onOpenChangelog: () => void;
  onOpenUpdate: () => void;
  onOpenSupport: () => void;
  sessionRail?: ReactNode;
  notice?: ReactNode;
  hiddenViews?: ViewId[];
  activeCount: number;
  activeSessionLabel?: string | null;
  /** True while the updater reports a release ready to install. */
  updateReady: boolean;
  updateVersion?: string | null;
  /** Update feed selected in settings; renders the BETA chip. */
  releaseChannel?: "stable" | "beta";
  ipcConnected: boolean;
  discordRunning: boolean;
  /** Exact client the client label, e.g. `Discord + BetterDiscord` or `Vesktop (arRPC)`. */
  clientLabel?: string | null;
  arpcActive?: boolean;
  children: ReactNode;
}

export const AppShell: React.FC<AppShellProps> = (props) => {
  const { layout } = usePlatform();
  if (layout === "orbit") {
    return <OrbitShell {...props} />;
  }

  const {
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
  } = props;

  const maximized = useWindowMaximized();

  useLayoutEffect(() => {
    document.documentElement.dataset.maximized = String(maximized);
  }, [maximized]);

  return (
    <div className="app-shell">
      <a href="#main-workspace" className="skip-link">
        Skip to main content
      </a>
      <TitleBar activeView={activeView} onOpenPalette={onOpenPalette} />
      <div className="shell-body">
        <Sidebar
          activeView={activeView}
          onNavigate={onNavigate}
          onOpenPalette={onOpenPalette}
          onOpenSettings={onOpenSettings}
          onOpenHelp={onOpenHelp}
          onOpenChangelog={onOpenChangelog}
          onOpenSupport={onOpenSupport}
          activeSessionCount={activeCount}
          activeSessionLabel={activeSessionLabel}
          hiddenViews={hiddenViews}
          updateReady={updateReady}
          updateVersion={updateVersion}
          releaseChannel={releaseChannel}
          onOpenUpdate={onOpenUpdate}
        />
        <section className="workspace" aria-label="Workspace">
          {sessionRail}
          <main id="main-workspace" className="workspace-scroll" tabIndex={-1}>
            <div className="content-pad">
              {notice}
              <div key={activeView} className="view-enter">
                {children}
              </div>
            </div>
          </main>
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
