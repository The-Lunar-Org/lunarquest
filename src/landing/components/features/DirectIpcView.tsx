import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Monitor, Power, Radio, Sparkles, Timer } from "lucide-react";
import { ArenaIcon, ConsoleIcon, HandheldIcon } from "../../../components/brand/ConsoleIcons";

type ConsolePlatform = "desktop" | "ps5" | "xbox";

interface LarpPreset {
  id: string;
  name: string;
  code: string;
  platform: ConsolePlatform;
  details: string;
  state: string;
  badge: string;
  isValorant?: boolean;
}

const PRESETS: LarpPreset[] = [
  {
    id: "700136079562375258",
    name: "VALORANT",
    code: "VAL",
    platform: "desktop",
    details: "Competitive (Ascent)",
    state: "In Match (11 - 9) · Squad 2 of 5",
    badge: "Radiant #1",
    isValorant: true,
  },
  {
    id: "1284567890123456789",
    name: "Grand Theft Auto VI",
    code: "GTA",
    platform: "ps5",
    details: "Story Mode — Leonida",
    state: "Vice City / Chapter 1",
    badge: "PS5",
  },
  {
    id: "1284567890123456780",
    name: "Grand Theft Auto VI",
    code: "GTA",
    platform: "xbox",
    details: "Exploring Vice City",
    state: "Chapter 1 · Jason & Lucia",
    badge: "Console Series",
  },
  {
    id: "730",
    name: "Counter-Strike 2",
    code: "CS2",
    platform: "desktop",
    details: "Mirage — Overtime",
    state: "Match Point (15 - 14)",
    badge: "Faceit #10",
  },
];

const VALORANT_STAGES = [
  { label: "Ascent · Overtime", details: "Competitive (Ascent)", state: "In Match (11 - 9) · Squad 2 of 5" },
  { label: "Sunset · Match Point", details: "Competitive (Sunset)", state: "In Match (12 - 10) · Squad 5 of 5" },
  { label: "Lobby · Ready", details: "In Lobby (Party 5/5)", state: "Queueing Competitive" },
  { label: "Agent Select · Haven", details: "Agent Select — Haven", state: "Locking Jett · 45s left" },
];

const VALORANT_RANKS = ["Radiant #1", "Immortal 3", "Ascendant 2", "Diamond 3"];

function formatElapsed(seconds: number): string {
  const hours = Math.floor(seconds / 3600).toString().padStart(2, "0");
  const minutes = Math.floor((seconds % 3600) / 60).toString().padStart(2, "0");
  const rest = Math.max(0, seconds % 60).toString().padStart(2, "0");
  return `${hours}:${minutes}:${rest}`;
}

export const DirectIpcView: React.FC = () => {
  const [selectedPreset, setSelectedPreset] = useState(PRESETS[0]);
  const [platform, setPlatform] = useState<ConsolePlatform>(PRESETS[0].platform);
  const [details, setDetails] = useState(PRESETS[0].details);
  const [state, setState] = useState(PRESETS[0].state);
  const [badge, setBadge] = useState(PRESETS[0].badge);
  const [includeTimer, setIncludeTimer] = useState(true);
  const [connected, setConnected] = useState(false);
  const [elapsed, setElapsed] = useState(862);

  useEffect(() => {
    if (!includeTimer) return;
    const timer = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [includeTimer]);

  const applyPreset = (preset: LarpPreset) => {
    setSelectedPreset(preset);
    setPlatform(preset.platform);
    setDetails(preset.details);
    setState(preset.state);
    setBadge(preset.badge);
    setElapsed(Math.floor(Math.random() * 600) + 200);
  };

  const handlePlatformChange = (p: ConsolePlatform) => {
    setPlatform(p);
    if (p === "ps5") setBadge("PS5");
    else if (p === "xbox") setBadge("Console Series");
    else if (selectedPreset.isValorant) setBadge("Radiant #1");
    else setBadge("PC");
  };

  const headerLabel = useMemo(() => {
    if (platform === "ps5") return "PLAYING ON PS5";
    if (platform === "xbox") return "PLAYING ON CONSOLE";
    return "PLAYING A GAME";
  }, [platform]);

  return (
    <div className="lq-feature-view lq-ipc-view">
      <header className="lq-feature-head">
        <div>
          <div className="lq-feature-kicker">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            LARP Rich Presence Studio
          </div>
          <h3>Custom Rich Presence studio with live profile preview.</h3>
          <p>
            Simulate a local gameplay presence with one-click console platform presets (Console 5 / Series / PC), dynamic arena matchmaking, and instant local Discord IPC output.
          </p>
        </div>
        <span className="lq-live-pill" data-active={connected}>
          <span className="lq-status-dot" aria-hidden="true" />
          {connected ? "Broadcasting" : "Local preview"}
        </span>
      </header>

      <div className="lq-ipc-layout">
        <div className="lq-ipc-editor">
          {/* Console Platform Presets */}
          <div className="lq-summary-label">1-Click Console Platform Presets</div>
          <div className="lq-larp-platform-bar" role="group" aria-label="Select a simulated console platform">
            <button
              type="button"
              className="lq-larp-platform-btn"
              data-active={platform === "desktop"}
              onClick={() => handlePlatformChange("desktop")}
            >
              <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
              <span>PC Native</span>
            </button>
            <button
              type="button"
              className="lq-larp-platform-btn"
              data-active={platform === "ps5"}
              onClick={() => handlePlatformChange("ps5")}
            >
              <HandheldIcon className="h-3.5 w-3.5" />
              <span>Console 5</span>
            </button>
            <button
              type="button"
              className="lq-larp-platform-btn"
              data-active={platform === "xbox"}
              onClick={() => handlePlatformChange("xbox")}
            >
              <ConsoleIcon className="h-3.5 w-3.5" />
              <span>Console Series</span>
            </button>
          </div>

          {/* Curated Presets */}
          <div className="lq-summary-label" style={{ marginTop: "12px" }}>
            Curated Presets
          </div>
          <div className="lq-preset-grid">
            {PRESETS.map((entry) => (
              <button
                key={entry.id + entry.platform}
                type="button"
                className="lq-preset"
                data-active={entry.id === selectedPreset.id && entry.platform === platform}
                onClick={() => applyPreset(entry)}
              >
                <span className="lq-preset-code">{entry.code}</span>
                <span className="lq-preset-name">{entry.name}</span>
                <span className="lq-preset-id">
                  {entry.platform.toUpperCase()} · {entry.badge}
                </span>
              </button>
            ))}
          </div>

          {/* Valorant Dynamic Matchmaker Context Panel */}
          {selectedPreset.isValorant ? (
            <div
              className="lq-ipc-form"
              style={{
                marginTop: "12px",
                borderColor: "rgba(255, 255, 255, 0.2)",
                background: "rgba(255, 255, 255, 0.02)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: "8px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <ArenaIcon className="h-3.5 w-3.5" />
                  <strong style={{ fontSize: "10px", color: "var(--lq-text)" }}>
                    Valorant Dynamic Matchmaker
                  </strong>
                </div>
                <span
                  style={{
                    fontSize: "7.5px",
                    fontFamily: "var(--lq-mono)",
                    color: "var(--lq-label)",
                  }}
                >
                  LIVE SIMULATION
                </span>
              </div>

              <div style={{ fontSize: "8.5px", color: "var(--lq-label)", marginBottom: "6px" }}>
                Select Match Stage:
              </div>
              <div className="lq-larp-chips">
                {VALORANT_STAGES.map((stg) => (
                  <button
                    key={stg.label}
                    type="button"
                    className="lq-larp-chip"
                    data-active={details === stg.details}
                    onClick={() => {
                      setDetails(stg.details);
                      setState(stg.state);
                    }}
                  >
                    {stg.label}
                  </button>
                ))}
              </div>

              <div
                style={{
                  fontSize: "8.5px",
                  color: "var(--lq-label)",
                  marginTop: "8px",
                  marginBottom: "6px",
                }}
              >
                Select Competitive Rank Badge:
              </div>
              <div className="lq-larp-chips">
                {VALORANT_RANKS.map((rk) => (
                  <button
                    key={rk}
                    type="button"
                    className="lq-larp-chip"
                    data-active={badge === rk}
                    onClick={() => setBadge(rk)}
                  >
                    {rk}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Editable Fields */}
          <div className="lq-ipc-form">
            <div className="lq-field-row">
              <label className="lq-field">
                <span>Details line</span>
                <input value={details} onChange={(event) => setDetails(event.target.value)} />
              </label>
              <label className="lq-field">
                <span>State line</span>
                <input value={state} onChange={(event) => setState(event.target.value)} />
              </label>
            </div>
            <div className="lq-field-row">
              <label className="lq-field">
                <span>Corner Badge Text</span>
                <input value={badge} onChange={(event) => setBadge(event.target.value)} />
              </label>
              <label className="lq-field">
                <span>Simulated Platform Header</span>
                <input value={headerLabel} readOnly style={{ opacity: 0.7 }} />
              </label>
            </div>
          </div>

          <div className="lq-ipc-timer-row">
            <div>
              <strong>Elapsed session timer</strong>
              <span>Broadcast real-time ticking duration in Discord presence.</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={includeTimer}
              className="lq-switch"
              onClick={() => setIncludeTimer((value) => !value)}
            >
              <span />
            </button>
          </div>

          <div className="lq-ipc-actions">
            <span className="lq-ipc-opcode">OP 1 / SET_ACTIVITY · ZERO TOKEN</span>
            <button
              type="button"
              className="lq-primary-btn"
              data-variant={connected ? "stop" : "start"}
              onClick={() => setConnected((value) => !value)}
            >
              {connected ? (
                <Power className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Radio className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {connected ? "Disconnect Presence" : "Connect / Send Activity"}
            </button>
          </div>
        </div>

        {/* Live Discord Profile Card Preview */}
        <aside className="lq-discord-preview" aria-label="Discord Rich Presence live preview">
          <div className="lq-discord-preview-head">
            <span>
              <Radio className="h-3 w-3" aria-hidden="true" /> Discord presence preview
            </span>
            <span className="lq-discord-live" data-active={connected}>
              <span className="lq-status-dot" aria-hidden="true" />
              {connected ? "Live" : "Preview"}
            </span>
          </div>

          <div className="lq-discord-profile">
            <span className="lq-discord-avatar" aria-hidden="true">
              <span />
            </span>
            <div>
              <strong>Your Discord profile</strong>
              <span>
                <span className="lq-status-dot" aria-hidden="true" /> Online
              </span>
            </div>
          </div>

          <div className="lq-discord-activity">
            <div className="lq-discord-art" aria-hidden="true">
              <span className="lq-discord-art-code">{selectedPreset.code}</span>
              <span
                className="lq-discord-art-badge"
                title={badge}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: "auto",
                  minWidth: "12px",
                  height: "12px",
                  borderRadius: "3px",
                  padding: "0 3px",
                  fontSize: "7px",
                  fontFamily: "var(--lq-mono)",
                  fontWeight: 700,
                  color: "#000",
                  background: "#fff",
                  boxShadow: "0 0 0 1px rgba(0,0,0,0.8)",
                }}
              >
                {badge}
              </span>
            </div>
            <div className="lq-discord-copy">
              <span className="lq-discord-kicker">{headerLabel}</span>
              <strong title={selectedPreset.name}>{selectedPreset.name}</strong>
              <span>{details || "No details set"}</span>
              <span>{state || "No state set"}</span>
              <span className="lq-discord-elapsed">
                <Timer className="h-3 w-3" aria-hidden="true" />
                {includeTimer ? `${formatElapsed(elapsed)} elapsed` : "Elapsed hidden"}
              </span>
            </div>
          </div>

          <div className="lq-discord-preview-foot">
            <span>{selectedPreset.name}</span>
            <span>{connected ? "synced to socket" : "local state"}</span>
          </div>

          <div className="lq-ipc-transport">
            <div className="lq-summary-label">Transport</div>
            <div>
              <span>Protocol</span>
              <strong>Discord IPC v1</strong>
            </div>
            <div>
              <span>Target</span>
              <strong>discord-ipc-0</strong>
            </div>
            <div>
              <span>Platform</span>
              <strong>{platform.toUpperCase()} Presence</strong>
            </div>
            <div>
              <span>Status</span>
              <strong>{connected ? "active broadcast" : "ready"}</strong>
            </div>
          </div>

          <div className="lq-preview-note">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Writes exclusively to the local Discord desktop client socket.</span>
          </div>
        </aside>
      </div>
    </div>
  );
};
