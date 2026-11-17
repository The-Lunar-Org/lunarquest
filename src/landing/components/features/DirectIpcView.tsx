import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Power, Radio, Sparkles, Timer } from "lucide-react";

interface Preset {
  name: string;
  code: string;
  id: string;
  details: string;
  state: string;
  image: string;
}

const PRESETS: Preset[] = [
  {
    name: "Space Marine 2",
    code: "SM2",
    id: "1261405904797044819",
    details: "Campaign - Chapter 4",
    state: "In Battle against Tyranids",
    image: "space_marine_2",
  },
  {
    name: "Genshin Impact",
    code: "GI",
    id: "367827983903490050",
    details: "Exploring Fontaine",
    state: "In Party (4/4)",
    image: "genshin",
  },
  {
    name: "Star Rail",
    code: "HSR",
    id: "1098196659600539659",
    details: "Penacony Express",
    state: "Simulated Universe",
    image: "star_rail",
  },
  {
    name: "VALORANT",
    code: "VA",
    id: "700136079562375258",
    details: "Competitive - Ascent",
    state: "In Match (11 - 9)",
    image: "valorant",
  },
];

function formatElapsed(seconds: number): string {
  const hours = Math.floor(seconds / 3600).toString().padStart(2, "0");
  const minutes = Math.floor((seconds % 3600) / 60).toString().padStart(2, "0");
  const rest = Math.max(0, seconds % 60).toString().padStart(2, "0");
  return `${hours}:${minutes}:${rest}`;
}

export const DirectIpcView: React.FC = () => {
  const [preset, setPreset] = useState(PRESETS[0]);
  const [appId, setAppId] = useState(PRESETS[0].id);
  const [details, setDetails] = useState(PRESETS[0].details);
  const [state, setState] = useState(PRESETS[0].state);
  const [image, setImage] = useState(PRESETS[0].image);
  const [includeTimer, setIncludeTimer] = useState(true);
  const [connected, setConnected] = useState(false);
  const [elapsed, setElapsed] = useState(862);
  const title = useMemo(() => {
    const found = PRESETS.find((entry) => entry.id === appId.trim());
    return found?.name ?? (details ? details.split(" - ")[0] : "Custom presence");
  }, [appId, details]);

  useEffect(() => {
    if (!includeTimer) return;
    const timer = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [includeTimer]);

  const applyPreset = (next: Preset) => {
    setPreset(next);
    setAppId(next.id);
    setDetails(next.details);
    setState(next.state);
    setImage(next.image);
    setElapsed(0);
  };

  return (
    <div className="lq-feature-view lq-ipc-view">
      <header className="lq-feature-head">
        <div>
          <div className="lq-feature-kicker">
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            Direct Discord IPC
          </div>
          <h3>Compose the presence locally.</h3>
          <p>Edit the payload, watch the Discord card update instantly, then write it to the local socket. No account token is requested.</p>
        </div>
        <span className="lq-live-pill" data-active={connected}>
          <span className="lq-status-dot" aria-hidden="true" />
          {connected ? "Connected" : "Local preview"}
        </span>
      </header>

      <div className="lq-ipc-layout">
        <div className="lq-ipc-editor">
          <div className="lq-summary-label">Quick presets</div>
          <div className="lq-preset-grid">
            {PRESETS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className="lq-preset"
                data-active={entry.id === preset.id}
                onClick={() => applyPreset(entry)}
              >
                <span className="lq-preset-code">{entry.code}</span>
                <span className="lq-preset-name">{entry.name}</span>
                <span className="lq-preset-id">{entry.id}</span>
              </button>
            ))}
          </div>

          <div className="lq-ipc-form">
            <label className="lq-field">
              <span>Discord application ID</span>
              <input
                value={appId}
                onChange={(event) => setAppId(event.target.value)}
                spellCheck={false}
                inputMode="numeric"
              />
            </label>
            <div className="lq-field-row">
              <label className="lq-field">
                <span>Details</span>
                <input value={details} onChange={(event) => setDetails(event.target.value)} />
              </label>
              <label className="lq-field">
                <span>State</span>
                <input value={state} onChange={(event) => setState(event.target.value)} />
              </label>
            </div>
            <div className="lq-field-row">
              <label className="lq-field">
                <span>Large image key</span>
                <input value={image} onChange={(event) => setImage(event.target.value)} spellCheck={false} />
              </label>
              <label className="lq-field">
                <span>Hover tooltip</span>
                <input value={preset.name} readOnly />
              </label>
            </div>
          </div>

          <div className="lq-ipc-timer-row">
            <div>
              <strong>Elapsed timer</strong>
              <span>Include the session start time in the presence.</span>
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
            <span className="lq-ipc-opcode">OP 1 / SET_ACTIVITY</span>
            <button type="button" className="lq-primary-btn" data-variant={connected ? "stop" : "start"} onClick={() => setConnected((value) => !value)}>
              {connected ? <Power className="h-3.5 w-3.5" aria-hidden="true" /> : <Radio className="h-3.5 w-3.5" aria-hidden="true" />}
              {connected ? "Disconnect IPC" : "Connect / Send Activity"}
            </button>
          </div>
        </div>

        <aside className="lq-discord-preview" aria-label="Discord Rich Presence preview">
          <div className="lq-discord-preview-head">
            <span><Radio className="h-3 w-3" aria-hidden="true" /> Discord presence</span>
            <span className="lq-discord-live" data-active={connected}>
              <span className="lq-status-dot" aria-hidden="true" />
              {connected ? "Live" : "Preview"}
            </span>
          </div>

          <div className="lq-discord-profile">
            <span className="lq-discord-avatar" aria-hidden="true"><span /></span>
            <div>
              <strong>Your Discord profile</strong>
              <span><span className="lq-status-dot" aria-hidden="true" /> Online</span>
            </div>
          </div>

          <div className="lq-discord-activity">
            <div className="lq-discord-art" aria-hidden="true">
              <span className="lq-discord-art-code">{preset.code}</span>
              <span className="lq-discord-art-badge" />
            </div>
            <div className="lq-discord-copy">
              <span className="lq-discord-kicker">Playing a game</span>
              <strong title={title}>{title}</strong>
              <span>{details || "No details set"}</span>
              <span>{state || "No state set"}</span>
              <span className="lq-discord-elapsed">
                <Timer className="h-3 w-3" aria-hidden="true" />
                {includeTimer ? `${formatElapsed(elapsed)} elapsed` : "Elapsed hidden"}
              </span>
            </div>
          </div>

          <div className="lq-discord-preview-foot">
            <span>{preset.name}</span>
            <span>{connected ? "synced" : "local"}</span>
          </div>

          <div className="lq-ipc-transport">
            <div className="lq-summary-label">Transport</div>
            <div><span>Protocol</span><strong>Discord IPC</strong></div>
            <div><span>Socket</span><strong>discord-ipc-0</strong></div>
            <div><span>State</span><strong>{connected ? "active" : "idle"}</strong></div>
          </div>

          <div className="lq-preview-note">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Writes only to the Discord desktop client on this device.</span>
          </div>
        </aside>
      </div>
    </div>
  );
};
