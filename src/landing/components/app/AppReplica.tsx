import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ChevronDown,
  Film,
  HelpCircle,
  History,
  Laptop,
  Minus,
  Play,
  Plus,
  MessageSquarePlus,
  Radio,
  RefreshCw,
  Search,
  Settings2,
  Sparkles,
  Square,
  Terminal,
  Trophy,
  X,
} from "lucide-react";
import { LunarMark } from "../LunarMark";
import { GameIcon } from "../GameIcon";
import { APP_VERSION, QUESTS, type PlatformKey } from "../../content";

const SIDEBAR_GROUPS = [
  {
    label: "Library",
    items: [
      { id: "catalog", label: "Quests", icon: Laptop, shortcut: 1 },
      { id: "video", label: "Video Quests", icon: Film, shortcut: 2 },
      { id: "leaderboard", label: "Leaderboard", icon: Trophy, shortcut: 3 },
    ],
  },
  {
    label: "Discord",
    items: [
      { id: "larp", label: "LARP Studio", icon: Sparkles, shortcut: 4 },
    ],
  },
  {
    label: "System",
    items: [
      { id: "runners", label: "Runners", icon: Terminal, shortcut: 5 },
      { id: "diagnostics", label: "Diagnostics", icon: Activity, shortcut: 6 },
    ],
  },
] as const;

interface AppReplicaProps {
  os: PlatformKey;
  className?: string;
}

const OS_LABEL: Record<PlatformKey, string> = {
  macos: "macOS",
  windows: "Windows 11",
  linux: "Linux",
};

const SHORTCUT: Record<PlatformKey, string> = {
  macos: "⌘",
  windows: "Ctrl",
  linux: "Ctrl",
};

function formatShortcut(os: PlatformKey, key: string | number): string {
  return os === "macos" ? `⌘ ${key}` : `Ctrl + ${key}`;
}

type PreviewTab = "active" | "queue" | "all" | "popular" | "darwin" | "win32" | "linux";

const TAB_PLATFORM: Record<"darwin" | "win32" | "linux", PlatformKey> = {
  darwin: "macos",
  win32: "windows",
  linux: "linux",
};

function formatSession(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
  const seconds = Math.max(0, totalSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}

const TrafficLights: React.FC = () => (
  <span className="lq-traffic-lights" aria-hidden="true">
    <span className="lq-traffic-light" />
    <span className="lq-traffic-light" />
    <span className="lq-traffic-light" />
  </span>
);

const CommandButton: React.FC<{ os: PlatformKey }> = ({ os }) => (
  <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
    <span
      className="lq-machine-chip"
      style={{
        fontSize: "8px",
        fontFamily: "var(--lq-mono)",
        padding: "2px 6px",
        borderRadius: "4px",
        border: "1px solid var(--lq-line)",
        background: "var(--lq-hover)",
        color: "var(--lq-label)",
        letterSpacing: "0.04em",
      }}
    >
      lunar-9a2f
    </span>
    <span className="lq-command-key" aria-hidden="true">
      <Search className="h-3 w-3" />
      <span>Command</span>
      <span className="lq-key">{formatShortcut(os, "K")}</span>
    </span>
  </div>
);

const AppTitleBar: React.FC<{ os: PlatformKey }> = ({ os }) => {
  if (os === "macos") {
    return (
      <div className="lq-titlebar lq-titlebar--mac">
        <div className="lq-titlebar-side">
          <TrafficLights />
        </div>
        <div className="lq-titlebar-center">
          <Laptop className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Quests</span>
        </div>
        <div className="lq-titlebar-side lq-titlebar-side--end">
          <CommandButton os={os} />
        </div>
      </div>
    );
  }

  if (os === "windows") {
    return (
      <div className="lq-titlebar lq-titlebar--windows">
        <div className="lq-titlebar-side">
          <LunarMark size={14} />
          <span className="lq-titlebar-view">Quests</span>
        </div>
        <div className="lq-titlebar-side lq-titlebar-side--end">
          <CommandButton os={os} />
          <span className="lq-caption-controls" aria-hidden="true">
            <span className="lq-caption-btn"><Minus className="h-3 w-3" /></span>
            <span className="lq-caption-btn"><Square className="h-2.5 w-2.5" /></span>
            <span className="lq-caption-btn"><X className="h-3 w-3" /></span>
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="lq-titlebar lq-titlebar--linux">
      <div className="lq-titlebar-side">
        <Laptop className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="lq-titlebar-view">Quests</span>
      </div>
      <div className="lq-titlebar-side lq-titlebar-side--end">
        <CommandButton os={os} />
        <span className="lq-caption-controls" aria-hidden="true">
          <span className="lq-caption-btn lq-caption-btn--round"><Minus className="h-2.5 w-2.5" /></span>
          <span className="lq-caption-btn lq-caption-btn--round"><Square className="h-2 w-2" /></span>
          <span className="lq-caption-btn lq-caption-btn--round"><X className="h-2.5 w-2.5" /></span>
        </span>
      </div>
    </div>
  );
};

const AppSidebar: React.FC<{ os: PlatformKey; onFocusSearch: () => void }> = ({
  os,
  onFocusSearch,
}) => (
  <aside className="lq-app-sidebar" aria-label="Preview application navigation">
    <div className="lq-sidebar-brand">
      <LunarMark size={21} />
      <div className="min-w-0">
        <div className="lq-sidebar-name">LunarQuest</div>
        <div className="lq-sidebar-sub">Quest companion</div>
      </div>
      <span className="lq-version-pill">v{APP_VERSION}</span>
    </div>

    <button type="button" className="lq-sidebar-search" onClick={onFocusSearch}>
      <Search className="h-3.5 w-3.5" aria-hidden="true" />
      <span>Search...</span>
      <span className="lq-key">{formatShortcut(os, "K")}</span>
    </button>

    <nav className="lq-sidebar-nav" aria-label="Preview views">
      {SIDEBAR_GROUPS.map((group) => (
        <div key={group.label} className="lq-sidebar-group">
          <div className="lq-sidebar-label">{group.label}</div>
          {group.items.map((item) => {
            const Icon = item.icon;
            const active = item.id === "catalog";
            return (
              <div
                key={item.id}
                className="lq-sidebar-item"
                data-active={active}
                aria-current={active ? "page" : undefined}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{item.label}</span>
                <span className="lq-sidebar-shortcut">
                  {formatShortcut(os, item.shortcut)}
                </span>
              </div>
            );
          })}
        </div>
      ))}
    </nav>

    <div className="lq-sidebar-bottom">
      <div className="lq-sidebar-item">
        <Settings2 className="h-4 w-4" aria-hidden="true" />
        <span>Settings</span>
        <span className="lq-sidebar-shortcut">{formatShortcut(os, ",")}</span>
      </div>
      <div className="lq-sidebar-item">
        <HelpCircle className="h-4 w-4" aria-hidden="true" />
        <span>Setup guide</span>
      </div>
      <div className="lq-sidebar-item">
        <History className="h-4 w-4" aria-hidden="true" />
        <span>Changelog</span>
        <span className="lq-sidebar-shortcut">v{APP_VERSION}</span>
      </div>
    </div>
  </aside>
);

const MobileAppNav: React.FC = () => (
  <div className="lq-mobile-app-nav" role="group" aria-label="Preview views">
    {[
      { label: "Quests", icon: Laptop, active: true },
      { label: "Video", icon: Film },
      { label: "LARP", icon: Sparkles },
      { label: "Board", icon: Trophy },
      { label: "Runners", icon: Terminal },
      { label: "Diagnostics", icon: Activity },
    ].map((item) => {
      const Icon = item.icon;
      return (
        <span key={item.label} className="lq-mobile-app-nav-item" data-active={Boolean(item.active)}>
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          {item.label}
        </span>
      );
    })}
  </div>
);

const QuestCard: React.FC<{
  quest: (typeof QUESTS)[number];
  os: PlatformKey;
  sessionStartedAt?: number;
  now: number;
  onStart: () => void;
  onStop: () => void;
}> = ({ quest, os, sessionStartedAt, now, onStart, onStop }) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const isActive = Boolean(sessionStartedAt);
  const elapsed = sessionStartedAt ? Math.max(0, Math.floor((now - sessionStartedAt) / 1000)) : 0;
  const remaining = Math.max(0, 900 - elapsed);
  const progress = Math.min(100, Math.round((elapsed / 900) * 100));
  const options = quest.executableOptions[os] ?? [quest.executables[os]];
  const [selectedExec, setSelectedExec] = useState(options[0]);

  useEffect(() => {
    setSelectedExec(quest.executableOptions[os][0] ?? quest.executables[os]);
    setPickerOpen(false);
  }, [os, quest]);

  return (
    <article className="lq-quest-card" data-running={isActive}>
      <div className="lq-quest-main">
        <GameIcon name={quest.name} iconUrl={quest.iconUrl} />
        <div className="lq-quest-copy">
          <div className="lq-quest-title-row">
            <h3 className="lq-quest-title" title={quest.name}>{quest.name}</h3>
            <span className="lq-quest-reward">
              <span className="lq-orb" aria-hidden="true" />
              {quest.reward}
            </span>
          </div>
          <div className="lq-quest-meta">
            <span className="lq-quest-category">{quest.category}</span>
            <span className="lq-quest-id">ID {quest.id}</span>
            <span className="lq-quest-support" data-native={quest.support[os] === "native"}>
              <span className="lq-status-dot" aria-hidden="true" />
              {quest.support[os] === "native" ? (os === "macos" ? ".app" : ".exe") : "IPC FALLBACK"}
            </span>
          </div>
        </div>
      </div>

      <div className="lq-exec-row">
        <button
          type="button"
          className="lq-exec-select"
          aria-expanded={pickerOpen}
          aria-label={`Choose executable for ${quest.name}`}
          onClick={() => setPickerOpen((open) => !open)}
        >
          <Terminal className="h-3 w-3" aria-hidden="true" />
          <span>{selectedExec}</span>
          <ChevronDown className="h-3 w-3" data-open={pickerOpen} aria-hidden="true" />
        </button>
        {pickerOpen ? (
          <div className="lq-exec-menu" role="listbox" aria-label={`Executable targets for ${quest.name}`}>
            {options.map((name) => (
              <button
                key={name}
                type="button"
                className="lq-exec-option"
                role="option"
                aria-selected={name === selectedExec}
                onClick={() => {
                  setSelectedExec(name);
                  setPickerOpen(false);
                }}
              >
                <Terminal className="h-3 w-3" aria-hidden="true" />
                <span>{name}</span>
                {name === selectedExec ? <span className="lq-exec-check">Active</span> : null}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {isActive ? (
        <div className="lq-session-row">
          <span className="lq-session-time">
            <span className="lq-session-ring" style={{ "--progress": `${progress}%` } as React.CSSProperties} aria-hidden="true" />
            {formatSession(remaining)} / 15:00
          </span>
          <span className="lq-session-percent">{progress}%</span>
        </div>
      ) : null}

      <div className="lq-card-actions">
        <button type="button" className="lq-card-action" data-variant={isActive ? "stop" : "start"} onClick={isActive ? onStop : onStart}>
          {isActive ? <Square className="h-3 w-3 fill-current" aria-hidden="true" /> : <Play className="h-3 w-3 fill-current" aria-hidden="true" />}
          {isActive ? "Stop session" : "Start quest"}
        </button>
        <span className="lq-card-queue" aria-hidden="true">+ Queue</span>
        <span className="lq-card-icon" aria-hidden="true"><Terminal className="h-3.5 w-3.5" /></span>
        <span className="lq-card-icon" aria-hidden="true"><Radio className="h-3.5 w-3.5" /></span>
      </div>

      {isActive ? (
        <span className="lq-card-progress" aria-hidden="true">
          <span style={{ width: `${progress}%` }} />
        </span>
      ) : null}
    </article>
  );
};

export const AppReplica: React.FC<AppReplicaProps> = ({ os, className = "" }) => {
  const [search, setSearch] = useState("");
  const [sessions, setSessions] = useState<Record<string, number>>({});
  const [queue, setQueue] = useState(false);
  const [selectedTab, setSelectedTab] = useState<PreviewTab>("active");
  const [now, setNow] = useState(() => Date.now());
  const searchRef = useRef<HTMLInputElement | null>(null);
  const hasSessions = Object.keys(sessions).length > 0;

  useEffect(() => {
    if (!hasSessions) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [hasSessions]);

  const tabQuests = useMemo(() => {
    if (selectedTab === "darwin" || selectedTab === "win32" || selectedTab === "linux") {
      return QUESTS.filter((quest) => quest.support[TAB_PLATFORM[selectedTab]] === "native");
    }
    return QUESTS;
  }, [selectedTab]);

  const filteredQuests = useMemo(() => {
    const query = search.trim().toLowerCase();
    return tabQuests.filter(
      (quest) =>
        !query ||
        quest.name.toLowerCase().includes(query) ||
        quest.category.toLowerCase().includes(query) ||
        quest.id.includes(query) ||
        quest.executables[os].toLowerCase().includes(query)
    );
  }, [os, search, tabQuests]);

  const tabs: Array<{ id: PreviewTab; label: string }> = [
    { id: "active", label: `Active Quests (${QUESTS.length})` },
    { id: "queue", label: `Queue (${QUESTS.length})` },
    { id: "all", label: "All (10,468)" },
    { id: "popular", label: "Popular" },
    { id: "darwin", label: "macOS" },
    { id: "win32", label: "Windows" },
    { id: "linux", label: "Linux" },
  ];

  const activeCount = Object.keys(sessions).length;

  const startQuest = (id: string) => {
    setSessions((current) => ({ ...current, [id]: Date.now() }));
  };

  const stopQuest = (id: string) => {
    setSessions((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  };

  const toggleQueue = () => {
    if (queue) {
      setQueue(false);
      setSessions({});
      return;
    }
    setQueue(true);
    startQuest(QUESTS[0].id);
  };

  return (
    <div
      className={`lq-app lq-app--${os} ${className}`}
      data-preview-os={os}
      role="region"
      aria-label={`Interactive LunarQuest ${OS_LABEL[os]} desktop app preview`}
    >
      <AppTitleBar os={os} />
      <div className="lq-app-body">
        <AppSidebar os={os} onFocusSearch={() => searchRef.current?.focus()} />
        <div className="lq-app-main">
          <MobileAppNav />
          <div className="lq-app-toolbar">
            <label className="lq-app-search">
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sr-only">Search quests</span>
              <input
                ref={searchRef}
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search quests, titles, or App ID..."
                spellCheck={false}
              />
              {search ? (
                <button type="button" onClick={() => setSearch("")} aria-label="Clear quest search">
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              ) : null}
            </label>
            <div className="lq-toolbar-actions">
              <span className="lq-live-pill">
                <span className="lq-status-dot" aria-hidden="true" />
                {QUESTS.length} active
              </span>
              <button type="button" className="lq-toolbar-btn">
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Sync library
              </button>
              <button type="button" className="lq-toolbar-btn">
                <MessageSquarePlus className="h-3 w-3" aria-hidden="true" />
                Missing game
              </button>
              <button type="button" className="lq-toolbar-btn">
                <Plus className="h-3 w-3" aria-hidden="true" />
                + Custom game
              </button>
              <button
                type="button"
                className="lq-primary-btn"
                data-variant={queue ? "stop" : "start"}
                onClick={toggleQueue}
              >
                {queue ? <Square className="h-3 w-3 fill-current" aria-hidden="true" /> : <Play className="h-3 w-3 fill-current" aria-hidden="true" />}
                {queue ? "Stop queue" : `Start queue (${QUESTS.length})`}
              </button>
            </div>
          </div>

          <div className="lq-app-content">
            <header className="lq-app-content-head">
              <div className="lq-app-eyebrow">
                <span className="lq-status-dot" aria-hidden="true" />
                Live Discord quests · zero token
                <span className="lq-app-count">{QUESTS.length} active</span>
              </div>
              <h2 className="lq-app-heading">Active quests</h2>
              <p className="lq-app-subhead">
                Live campaigns matched to verified executables. Nothing here reads, requests, or transmits your Discord token.
              </p>
            </header>

            <div className="lq-app-filters" role="group" aria-label="Filter quests">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className="lq-app-filter"
                  data-active={selectedTab === tab.id}
                  aria-pressed={selectedTab === tab.id}
                  onClick={() => setSelectedTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {queue ? (
              <div className="lq-queue-strip">
                <span className="lq-queue-strip-left">
                  <span className="lq-status-dot" aria-hidden="true" />
                  <span className="lq-queue-label">Sequential · 1/{QUESTS.length}</span>
                  <span className="lq-queue-name">{QUESTS[0].name}</span>
                </span>
                <span className="lq-queue-right">running 15:00</span>
              </div>
            ) : null}

            {filteredQuests.length ? (
              <div className="lq-quest-grid">
                {filteredQuests.map((quest) => (
                  <QuestCard
                    key={quest.id}
                    quest={quest}
                    os={os}
                    sessionStartedAt={sessions[quest.id]}
                    now={now}
                    onStart={() => startQuest(quest.id)}
                    onStop={() => stopQuest(quest.id)}
                  />
                ))}
              </div>
            ) : (
              <div className="lq-app-empty">
                <Search className="h-5 w-5" aria-hidden="true" />
                <div>
                  <strong>No matching quests</strong>
                  <span>Try a game name, title, or application ID.</span>
                </div>
              </div>
            )}
          </div>

          <div className="lq-app-statusbar" aria-live="polite">
            <span className="lq-status-item">
              <span className="lq-status-dot" aria-hidden="true" />
              {activeCount > 0 ? "Running" : "Ready"}
            </span>
            <span className="lq-status-divider" aria-hidden="true" />
            <span className="lq-status-item">
              <span className="lq-status-dot" aria-hidden="true" />
              IPC ready
            </span>
            <span className="lq-status-item lq-status-item--hide-sm">
              <span className="lq-status-dot" aria-hidden="true" />
              Machine: lunar-9a2f
            </span>
            <span className="lq-status-spacer" />
            <span className="lq-status-item lq-status-item--hide-sm">
              Tray: dock hidden on minimize
            </span>
            <span>{OS_LABEL[os]} · native</span>
            <span>v{APP_VERSION}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
