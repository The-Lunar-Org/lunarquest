import React, { useEffect, useState } from "react";
import { CheckCircle2, Info, Power, Radio, Sparkles, Timer } from "lucide-react";
import { DiscordIpcStatus } from "../types";
import { usePlatform } from "../platform/PlatformProvider";
import { Button } from "./ui/Button";
import { Field, Input } from "./ui/Input";
import { Switch } from "./ui/Switch";

interface DirectIpcControllerProps {
  ipcStatus: DiscordIpcStatus | null;
  onConnectIpc: (
    clientId: string,
    details?: string,
    state?: string,
    largeImageKey?: string,
    largeImageText?: string,
    startTimestamp?: number
  ) => Promise<void>;
  onDisconnectIpc: () => Promise<void>;
  isConnecting: boolean;
  prefillClientId?: string;
  prefillGameName?: string;
}

interface PresetQuest {
  name: string;
  code: string;
  id: string;
  details: string;
  state: string;
  imageKey: string;
}

const PRESET_QUESTS: PresetQuest[] = [
  {
    name: "Space Marine 2",
    code: "SM2",
    id: "1261405904797044819",
    details: "Campaign - Chapter 4",
    state: "In Battle against Tyranids",
    imageKey: "space_marine_2",
  },
  {
    name: "Genshin Impact",
    code: "GI",
    id: "367827983903490050",
    details: "Exploring Fontaine",
    state: "In Party (4/4)",
    imageKey: "genshin",
  },
  {
    name: "Star Rail",
    code: "HSR",
    id: "1098196659600539659",
    details: "Penacony Express",
    state: "Simulated Universe",
    imageKey: "star_rail",
  },
  {
    name: "VALORANT",
    code: "VA",
    id: "700136079562375258",
    details: "Competitive - Ascent",
    state: "In Match (11 - 9)",
    imageKey: "valorant",
  },
  {
    name: "THE FINALS",
    code: "TF",
    id: "1172605886619889694",
    details: "Quick Cash - Monaco",
    state: "Squad Round 2",
    imageKey: "the_finals",
  },
];

function PresetGlyph({ code }: { code: string }) {
  if (code === "SM2") {
    return (
      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path d="M16 4.8 25 9.4v8.3L16 27l-9-9.3V9.4L16 4.8Z" stroke="currentColor" strokeWidth="1.25" />
        <path d="m11.4 13.1 4.6 4.6 4.6-4.6M16 17.7v4.2" stroke="currentColor" strokeWidth="1.25" />
      </svg>
    );
  }
  if (code === "GI") {
    return (
      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path d="m16 4 2.8 9.2L28 16l-9.2 2.8L16 28l-2.8-9.2L4 16l9.2-2.8L16 4Z" stroke="currentColor" strokeWidth="1.25" />
        <circle cx="16" cy="16" r="3.2" stroke="currentColor" strokeWidth="1.25" />
      </svg>
    );
  }
  if (code === "HSR") {
    return (
      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <ellipse cx="16" cy="16" rx="10.5" ry="5.2" transform="rotate(-28 16 16)" stroke="currentColor" strokeWidth="1.25" />
        <ellipse cx="16" cy="16" rx="10.5" ry="5.2" transform="rotate(32 16 16)" stroke="currentColor" strokeWidth="1.25" />
        <circle cx="23.3" cy="9.6" r="1.8" fill="currentColor" />
        <circle cx="16" cy="16" r="2.2" fill="currentColor" />
      </svg>
    );
  }
  if (code === "VA") {
    return (
      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <circle cx="16" cy="16" r="9.2" stroke="currentColor" strokeWidth="1.25" />
        <circle cx="16" cy="16" r="3" stroke="currentColor" strokeWidth="1.25" />
        <path d="M16 3.5v6.2M16 22.3v6.2M3.5 16h6.2M22.3 16h6.2" stroke="currentColor" strokeWidth="1.25" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path d="M16 3.8 27 16 16 28.2 5 16 16 3.8Z" stroke="currentColor" strokeWidth="1.25" />
      <path d="M16 9.5 21.8 16 16 22.5 10.2 16 16 9.5Z" stroke="currentColor" strokeWidth="1.25" />
      <path d="M16 13.5V18.5" stroke="currentColor" strokeWidth="1.25" />
    </svg>
  );
}

function formatElapsed(seconds: number): string {
  const hours = Math.floor(seconds / 3600).toString().padStart(2, "0");
  const minutes = Math.floor((seconds % 3600) / 60).toString().padStart(2, "0");
  const rest = (seconds % 60).toString().padStart(2, "0");
  return `${hours}:${minutes}:${rest}`;
}

const PRESET_TONES: Record<string, string> = {
  SM2: "rgba(92, 112, 138, 0.5)",
  GI: "rgba(66, 124, 118, 0.46)",
  HSR: "rgba(108, 91, 142, 0.46)",
  VA: "rgba(156, 74, 78, 0.42)",
  TF: "rgba(148, 118, 62, 0.42)",
};

function presenceMonogram(title: string): string {
  const words = title
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "DC";
  return (words[0][0] + (words[1]?.[0] ?? "")).toUpperCase();
}

function presenceArt(seed: string, tone?: string): string {
  if (tone) {
    return `radial-gradient(circle at 28% 22%, ${tone}, transparent 62%), linear-gradient(145deg, rgba(255,255,255,0.16), rgba(255,255,255,0.02) 58%, rgba(0,0,0,0.28))`;
  }
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) % 360;
  return `radial-gradient(circle at 28% 22%, hsla(${hash}, 32%, 44%, 0.46), transparent 62%), linear-gradient(145deg, rgba(255,255,255,0.16), rgba(255,255,255,0.02) 58%, rgba(0,0,0,0.28))`;
}

export const DirectIpcController: React.FC<DirectIpcControllerProps> = ({
  ipcStatus,
  onConnectIpc,
  onDisconnectIpc,
  isConnecting,
  prefillClientId,
  prefillGameName,
}) => {
  const { actualOs } = usePlatform();
  const [clientId, setClientId] = useState(prefillClientId || PRESET_QUESTS[0].id);
  const [details, setDetails] = useState(PRESET_QUESTS[0].details);
  const [state, setState] = useState(PRESET_QUESTS[0].state);
  const [largeImageKey, setLargeImageKey] = useState(PRESET_QUESTS[0].imageKey);
  const [largeImageText, setLargeImageText] = useState(PRESET_QUESTS[0].name);
  const [includeTimestamp, setIncludeTimestamp] = useState(true);
  const [previewStartedAt, setPreviewStartedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!includeTimestamp) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [includeTimestamp]);

  useEffect(() => {
    if (prefillClientId) setClientId(prefillClientId);
    if (prefillGameName) {
      setLargeImageText(prefillGameName);
      setDetails(`Playing ${prefillGameName}`);
    }
  }, [prefillClientId, prefillGameName]);

  const isConnected = ipcStatus?.is_connected ?? false;
  const selectedPreset = PRESET_QUESTS.find((preset) => preset.id === clientId.trim());
  const presenceTitle =
    selectedPreset?.name || largeImageText.trim() || details.trim() || "Custom Discord presence";
  const elapsed = includeTimestamp ? Math.max(0, Math.floor((now - previewStartedAt) / 1000)) : 0;

  const applyPreset = (preset: PresetQuest) => {
    setClientId(preset.id);
    setDetails(preset.details);
    setState(preset.state);
    setLargeImageKey(preset.imageKey);
    setLargeImageText(preset.name);
    setPreviewStartedAt(Date.now());
    setNow(Date.now());
  };

  const connect = () => {
    if (!clientId.trim()) return;
    void onConnectIpc(
      clientId.trim(),
      details.trim() || undefined,
      state.trim() || undefined,
      largeImageKey.trim() || undefined,
      largeImageText.trim() || undefined,
      includeTimestamp ? Math.floor(Date.now() / 1000) : undefined
    );
  };

  return (
    <div className="space-y-4">
      <header className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-3">
        <div>
          <div className="section-label flex items-center gap-1.5">
            <Radio className="h-3 w-3" />
            Local transport
          </div>
          <h1 className="mt-1 text-[20px] font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
            Direct Discord IPC
          </h1>
          <p className="mt-0.5 max-w-xl text-[11px] leading-5 text-[var(--text-secondary)]">
            Compose a Rich Presence payload and write it directly to the local Discord client.
          </p>
        </div>
        <span className="flex shrink-0 items-center gap-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isConnected ? "live-dot bg-[var(--success)]" : "bg-[var(--text-tertiary)]"
            }`}
          />
          {isConnected ? "Connected" : "Ready"}
        </span>
      </header>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <section>
            <div className="mb-2 flex items-center justify-between">
              <div className="section-label flex items-center gap-1.5">
                <Sparkles className="h-3 w-3" />
                Quick presets
              </div>
              <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
                {PRESET_QUESTS.length} targets
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {PRESET_QUESTS.map((preset) => {
                const active = preset.id === clientId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isConnected}
                    aria-pressed={active}
                    data-active={active}
                    data-spotlight
                    onClick={() => applyPreset(preset)}
                    className="preset-card group"
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span className="preset-glyph">
                        <PresetGlyph code={preset.code} />
                      </span>
                      <span
                        className={`h-2 w-2 rounded-full border transition-all ${
                          active
                            ? "border-[var(--text-primary)] bg-[var(--text-primary)] shadow-[0_0_12px_rgba(255,255,255,0.45)]"
                            : "border-[var(--border-strong)] bg-transparent group-hover:border-[var(--text-tertiary)]"
                        }`}
                      />
                    </span>
                    <span className="mt-3 block truncate text-[11px] font-semibold text-[var(--text-primary)]">
                      {preset.name}
                    </span>
                    <span className="mt-1 block truncate font-mono text-[8.5px] text-[var(--text-tertiary)]">
                      {preset.id}
                    </span>
                    <span className="mt-2 flex items-center justify-between border-t border-[var(--border-subtle)] pt-1.5 font-mono text-[8px] uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
                      <span>{preset.imageKey}</span>
                      <span className={active ? "text-[var(--text-primary)]" : ""}>
                        {active ? "Selected" : "Apply"}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="surface-card rounded-[var(--window-radius)] p-4" data-spotlight>
            <div className="mb-4 flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div>
                <div className="section-label">Activity payload</div>
                <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
                  Changes render in the Discord preview instantly.
                </div>
              </div>
              <span className="font-mono text-[9px] text-[var(--text-tertiary)]">OP 1 / SET_ACTIVITY</span>
            </div>

            <div className="space-y-4">
              <Field label="Discord application ID" required hint="Numeric snowflake">
                <Input
                  value={clientId}
                  onChange={(event) => setClientId(event.target.value)}
                  disabled={isConnected}
                  placeholder="1261405904797044819"
                  className="font-mono"
                />
              </Field>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Details">
                  <Input
                    value={details}
                    onChange={(event) => setDetails(event.target.value)}
                    disabled={isConnected}
                    placeholder="Campaign mode"
                  />
                </Field>
                <Field label="State">
                  <Input
                    value={state}
                    onChange={(event) => setState(event.target.value)}
                    disabled={isConnected}
                    placeholder="In battle"
                  />
                </Field>
                <Field label="Large image key">
                  <Input
                    value={largeImageKey}
                    onChange={(event) => setLargeImageKey(event.target.value)}
                    disabled={isConnected}
                    placeholder="game_icon"
                    className="font-mono"
                  />
                </Field>
                <Field label="Hover tooltip">
                  <Input
                    value={largeImageText}
                    onChange={(event) => setLargeImageText(event.target.value)}
                    disabled={isConnected}
                    placeholder="Space Marine 2"
                  />
                </Field>
              </div>

              <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3.5">
                <div>
                  <div className="text-[11px] font-medium text-[var(--text-primary)]">Elapsed timer</div>
                  <div className="mt-0.5 text-[10px] text-[var(--text-tertiary)]">
                    Include the current session start time in presence.
                  </div>
                </div>
                <Switch
                  checked={includeTimestamp}
                  onCheckedChange={setIncludeTimestamp}
                  label="Include elapsed timer"
                  disabled={isConnected}
                />
              </div>

              <div className="flex justify-end border-t border-[var(--border-subtle)] pt-3.5">
                {isConnected ? (
                  <Button
                    variant="danger"
                    icon={<Power className="h-3.5 w-3.5" />}
                    onClick={() => void onDisconnectIpc()}
                  >
                    Disconnect IPC
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    icon={<Radio className="h-3.5 w-3.5" />}
                    loading={isConnecting}
                    disabled={!clientId.trim()}
                    onClick={connect}
                  >
                    {isConnecting ? "Connecting" : "Connect Discord IPC"}
                  </Button>
                )}
              </div>
            </div>
          </section>
        </div>

        <aside className="space-y-3 lg:sticky lg:top-4">
          <section
            className={`discord-presence-card rounded-[var(--window-radius)] border p-3 transition-all ${
              isConnected
                ? "border-white/[0.16] bg-[#111214] shadow-[0_0_0_1px_rgba(255,255,255,0.04),0_24px_60px_rgba(0,0,0,0.36)]"
                : "border-[var(--border-subtle)] bg-[#0d0e11]"
            }`}
            data-spotlight
          >
            <div className="flex items-center justify-between border-b border-white/[0.07] pb-2.5">
              <div className="section-label flex items-center gap-1.5 text-white/55">
                <Radio className="h-3 w-3" />
                Discord presence
              </div>
              <span
                className={`flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.09em] ${
                  isConnected ? "text-emerald-300" : "text-white/35"
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${isConnected ? "live-dot bg-emerald-400" : "bg-white/25"}`} />
                {isConnected ? "Live" : "Preview"}
              </span>
            </div>

            <div className="mt-3 flex items-center gap-2 border-b border-white/[0.07] pb-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/[0.06]">
                <span className="block h-3 w-3 rounded-full border border-white/40 bg-white/20" />
              </span>
              <div>
                <div className="text-[11px] font-semibold text-white">Your Discord profile</div>
                <div className="flex items-center gap-1.5 text-[9px] text-white/40">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Online
                </div>
              </div>
            </div>

            <div className="discord-activity mt-3 overflow-hidden rounded-[6px] border border-white/[0.08] bg-[#1b1d22]">
              <div className="flex gap-3 p-3">
                <div
                  className="presence-art relative flex h-[60px] w-[60px] shrink-0 flex-col items-center justify-center overflow-hidden rounded-[4px] border border-white/[0.14]"
                  style={{ background: presenceArt(presenceTitle, selectedPreset ? PRESET_TONES[selectedPreset.code] : undefined) }}
                >
                  <span className="presence-art-grid absolute inset-0 opacity-35" aria-hidden="true" />
                  {selectedPreset ? (
                    <span className="relative h-8 w-8 text-white/90">
                      <PresetGlyph code={selectedPreset.code} />
                    </span>
                  ) : (
                    <span className="relative font-mono text-[14px] font-semibold tracking-[-0.04em] text-white/90">
                      {presenceMonogram(presenceTitle)}
                    </span>
                  )}
                  <span className="relative mt-1 max-w-[52px] truncate font-mono text-[6.5px] uppercase tracking-[0.06em] text-white/55">
                    {largeImageKey || "no image"}
                  </span>
                  <span
                    className={`absolute -bottom-1 -right-1 h-3 w-3 rounded-full border-2 border-[#1b1d22] ${
                      isConnected ? "bg-emerald-400" : "bg-zinc-500"
                    }`}
                  />
                </div>

                <div className="min-w-0 flex-1 py-0.5">
                  <div className="font-mono text-[8px] uppercase tracking-[0.08em] text-white/35">
                    Playing a game
                  </div>
                  <div className="mt-0.5 truncate text-[11px] font-semibold text-white" title={presenceTitle}>
                    {presenceTitle}
                  </div>
                  <div className="mt-1.5 truncate text-[10px] text-white/75">{details || "No details set"}</div>
                  <div className="mt-0.5 truncate text-[10px] text-white/55">{state || "No state set"}</div>
                  <div className="mt-1.5 flex items-center gap-1 font-mono text-[9px] text-white/45">
                    <Timer className="h-2.5 w-2.5" />
                    {includeTimestamp ? `${formatElapsed(elapsed)} elapsed` : "Elapsed hidden"}
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-white/[0.07] px-3 py-2">
                <span className="truncate font-mono text-[8px] uppercase tracking-[0.06em] text-white/30">
                  {largeImageText || "Hover tooltip unset"}
                </span>
                <span className="font-mono text-[8px] text-white/30">
                  {isConnected ? "active" : "preview"}
                </span>
              </div>
            </div>

            <div className="mt-2 flex items-center justify-between font-mono text-[8px] text-white/30">
              <span className="truncate">APP {clientId || "unset"}</span>
              <span>{isConnected ? "SYNCED" : "LOCAL"}</span>
            </div>
          </section>

          <div className="surface-card rounded-[var(--window-radius)] p-3" data-spotlight>
            <div className="section-label">Apply presence</div>
            <p className="mt-1 text-[10px] leading-5 text-[var(--text-tertiary)]">
              Writes the current payload to <span className="font-mono">discord-ipc-0</span> with this Quest's
              application ID.
            </p>
            <div className="mt-2">
              {isConnected ? (
                <Button
                  variant="danger"
                  className="w-full"
                  icon={<Power className="h-3.5 w-3.5" />}
                  onClick={() => void onDisconnectIpc()}
                >
                  Disconnect IPC
                </Button>
              ) : (
                <Button
                  variant="primary"
                  className="w-full"
                  icon={<Radio className="h-3.5 w-3.5" />}
                  loading={isConnecting}
                  disabled={!clientId.trim()}
                  onClick={connect}
                >
                  {isConnecting ? "Connecting" : "Connect / Send Activity"}
                </Button>
              )}
            </div>
          </div>

          <div className="surface-card rounded-[var(--window-radius)] p-4" data-spotlight>
            <div className="section-label">Transport</div>
            <div className="mt-2 space-y-2.5 text-[10.5px]">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[var(--text-tertiary)]">Protocol</span>
                <span className="font-mono text-[var(--text-secondary)]">Discord IPC</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[var(--text-tertiary)]">Socket</span>
                <span className="truncate font-mono text-[var(--text-secondary)] select-text">
                  {actualOs === "windows" ? "\\\\.\\pipe\\discord-ipc-0" : "discord-ipc-0"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[var(--text-tertiary)]">State</span>
                <span
                  className={`flex items-center gap-1 font-mono ${
                    isConnected ? "text-[var(--success)]" : "text-[var(--text-secondary)]"
                  }`}
                >
                  {isConnected && <CheckCircle2 className="h-3 w-3" />}
                  {isConnected ? "active" : "idle"}
                </span>
              </div>
              {ipcStatus?.active_client_id && (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[var(--text-tertiary)]">Client</span>
                  <span className="truncate font-mono text-[var(--text-secondary)]">{ipcStatus.active_client_id}</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3 text-[10px] leading-5 text-[var(--text-secondary)]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)]" />
            <span>
              {actualOs === "windows"
                ? "Frames are written to the local Discord named pipe (\\\\.\\pipe\\discord-ipc-0..9) on this device only."
                : "Local Unix socket frames are sent only to the Discord desktop client on this device."}
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
};
