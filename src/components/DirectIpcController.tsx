import React, { useEffect, useState } from "react";
import { CheckCircle2, Info, Power, Radio, Sparkles } from "lucide-react";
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

const PRESET_QUESTS = [
  {
    name: "Space Marine 2",
    id: "1261405904797044819",
    details: "Campaign - Chapter 4",
    state: "In Battle against Tyranids",
    imageKey: "space_marine_2",
  },
  {
    name: "Genshin Impact",
    id: "367827983903490050",
    details: "Exploring Fontaine",
    state: "In Party (4/4)",
    imageKey: "genshin",
  },
  {
    name: "Star Rail",
    id: "1098196659600539659",
    details: "Penacony Express",
    state: "Simulated Universe",
    imageKey: "star_rail",
  },
  {
    name: "VALORANT",
    id: "700136079562375258",
    details: "Competitive - Ascent",
    state: "In Match (11 - 9)",
    imageKey: "valorant",
  },
  {
    name: "THE FINALS",
    id: "1172605886619889694",
    details: "Quick Cash - Monaco",
    state: "Squad Round 2",
    imageKey: "the_finals",
  },
];

export const DirectIpcController: React.FC<DirectIpcControllerProps> = ({
  ipcStatus,
  onConnectIpc,
  onDisconnectIpc,
  isConnecting,
  prefillClientId,
  prefillGameName,
}) => {
  const { actualOs } = usePlatform();
  const [clientId, setClientId] = useState(prefillClientId || "1261405904797044819");
  const [details, setDetails] = useState("Playing Quest Session");
  const [state, setState] = useState("In-Game");
  const [largeImageKey, setLargeImageKey] = useState("game_icon");
  const [largeImageText, setLargeImageText] = useState(prefillGameName || "Quest Companion");
  const [includeTimestamp, setIncludeTimestamp] = useState(true);

  useEffect(() => {
    if (prefillClientId) setClientId(prefillClientId);
    if (prefillGameName) {
      setLargeImageText(prefillGameName);
      setDetails(`Playing ${prefillGameName}`);
    }
  }, [prefillClientId, prefillGameName]);

  const isConnected = ipcStatus?.is_connected ?? false;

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
          <h1 className="text-[18px] font-semibold tracking-tight text-[var(--text-primary)]">Direct Discord IPC</h1>
          <p className="mt-0.5 max-w-xl text-[11px] leading-5 text-[var(--text-secondary)]">
            Write Rich Presence activity directly to the local Discord client without spawning a runner window.
          </p>
        </div>
        <span className="flex shrink-0 items-center gap-1.5 rounded border border-[var(--border-subtle)] px-2 py-1 font-mono text-[9px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
          <span className={`h-1.5 w-1.5 rounded-full ${isConnected ? "bg-[var(--success)]" : "bg-[var(--text-tertiary)]"}`} />
          {isConnected ? "Connected" : "Ready"}
        </span>
      </header>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
        <div className="space-y-4">
          <div>
            <div className="mb-2 flex items-center gap-1.5 section-label">
              <Sparkles className="h-3 w-3" />
              Quick presets
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_QUESTS.map((preset) => (
                <Button
                  key={preset.id}
                  compact
                  variant={clientId === preset.id ? "primary" : "secondary"}
                  disabled={isConnected}
                  onClick={() => {
                    setClientId(preset.id);
                    setDetails(preset.details);
                    setState(preset.state);
                    setLargeImageKey(preset.imageKey);
                    setLargeImageText(preset.name);
                  }}
                >
                  {preset.name}
                </Button>
              ))}
            </div>
          </div>

          <div className="rounded-[var(--window-radius)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-4">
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
          </div>
        </div>

        <aside className="space-y-3">
          <div className="rounded-[var(--window-radius)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-4">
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
                <span className={`flex items-center gap-1 font-mono ${isConnected ? "text-[var(--success)]" : "text-[var(--text-secondary)]"}`}>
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
                ? "Direct named-pipe IPC is unavailable on Windows. Use a runner session for presence detection."
                : "Local Unix socket frames are sent only to the Discord desktop client on this device."}
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
};
