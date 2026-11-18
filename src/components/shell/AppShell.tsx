import React, { useLayoutEffect, type ReactNode } from "react";
import type { ViewId } from "../../types";
import { useWindowMaximized } from "../../platform/nativeWindow";
import { Sidebar } from "./Sidebar";
import { StatusBar } from "./StatusBar";
import { TitleBar } from "./TitleBar";

interface AppShellProps {
  activeView: ViewId;
  onNavigate: (view: ViewId) => void;
  onOpenPalette: () => void;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
  onOpenChangelog: () => void;
  sessionRail?: ReactNode;
  activeCount: number;
  ipcConnected: boolean;
  discordRunning: boolean;
  /** Exact client label, e.g. `Discord + BetterDiscord` or `Vesktop (arRPC)`. */
  clientLabel?: string | null;
  arpcActive?: boolean;
  children: ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeView,
  onNavigate,
  onOpenPalette,
  onOpenSettings,
  onOpenHelp,
  onOpenChangelog,
  sessionRail,
  activeCount,
  ipcConnected,
  discordRunning,
  clientLabel,
  arpcActive,
  children,
}) => {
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
        />
        <section className="workspace" aria-label="Workspace">
          {sessionRail}
          <main id="main-workspace" className="workspace-scroll" tabIndex={-1}>
            <div className="content-pad">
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
