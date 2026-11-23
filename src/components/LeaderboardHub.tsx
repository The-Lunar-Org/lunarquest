import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  Globe2,
  KeyRound,
  HardDrive,
  Lock,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Trophy,
} from "lucide-react";
import type { LedgerSummary } from "../types";
import {
  checkLeaderboardHandle,
  getLeaderboardEvents,
  getLeaderboardPage,
  getLeaderboardStats,
  recoverLeaderboardIdentity,
  sendLeaderboardConsent,
  updateLeaderboardHandle,
  type LeaderboardEvent,
  type LeaderboardPlatform,
  type LeaderboardRow,
  type LeaderboardSort,
  type LeaderboardStats,
  type LeaderboardWindow,
} from "../lib/leaderboardApi";
import {
  getDeviceId,
  getErasureToken,
  getMachineUsername,
  isLeaderboardOptedIn,
  setLeaderboardOptIn,
  setMachineUsername,
} from "../lib/telemetry";
import { ErasurePanel } from "./ErasurePanel";
import { EventFeed } from "./leaderboard/EventFeed";
import { LeaderboardKpis } from "./leaderboard/LeaderboardKpis";
import { LocalVault } from "./leaderboard/LocalVault";
import { RankingsTable } from "./leaderboard/RankingsTable";
import { Button } from "./ui/Button";
import { Input, Select } from "./ui/Input";
import { SearchInput } from "./ui/SearchInput";
import { SegmentedControl } from "./ui/SegmentedControl";

const EMPTY_STATS: LeaderboardStats = {
  totalUsers: 0,
  desktopRunners: 0,
  extensionUsers: 0,
  totalQuests: 0,
  totalMinutes: 0,
  totalHours: 0,
  totalOrbs: 0,
  activeNow: 0,
  desktopQuests: 0,
  videoQuests: 0,
};

type Tab = "community" | "vault";
type Status = "loading" | "live" | "in_build" | "offline";

const consentText =
  "I agree to share my public alias, platform, and completed quest statistics on the public LunarQuest leaderboard.";

export const LeaderboardHub: React.FC = () => {
  const [tab, setTab] = useState<Tab>("community");
  const [windowValue, setWindowValue] = useState<LeaderboardWindow>("all");
  const [platform, setPlatform] = useState<LeaderboardPlatform>("all");
  const [sort, setSort] = useState<LeaderboardSort>("orbs");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);

  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [stats, setStats] = useState<LeaderboardStats>(EMPTY_STATS);
  const [events, setEvents] = useState<LeaderboardEvent[]>([]);
  const [status, setStatus] = useState<Status>("loading");
  const [loading, setLoading] = useState(false);
  const [cursor, setCursor] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);
  const requestSeq = useRef(0);

  const [localLedger, setLocalLedger] = useState<LedgerSummary | null>(null);
  const [localError, setLocalError] = useState(false);

  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [optedIn, setOptedIn] = useState(isLeaderboardOptedIn);
  const [consentChecked, setConsentChecked] = useState(isLeaderboardOptedIn);
  const [handle, setHandle] = useState(getMachineUsername);
  const [handleError, setHandleError] = useState<string | null>(null);
  const [handleStatus, setHandleStatus] = useState<"idle" | "checking" | "saving" | "saved">("idle");
  const [optInBusy, setOptInBusy] = useState(false);
  const [recoveryHandle, setRecoveryHandle] = useState(handle);
  const [recoveryKey, setRecoveryKey] = useState("");
  const [showRecoveryKey, setShowRecoveryKey] = useState(false);
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryMessage, setRecoveryMessage] = useState<string | null>(null);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const recoveryKeyValue = useMemo(() => getErasureToken(), []);

  const loadCommunity = useCallback(
    async (options: { reset?: boolean; cursor?: string | null } = {}) => {
      const reset = options.reset ?? true;
      const seq = ++requestSeq.current;
      setLoading(true);
      try {
        const [page, statsResult, eventsResult] = await Promise.all([
          getLeaderboardPage({
            window: windowValue,
            platform,
            sort,
            limit: 50,
            cursor: reset ? null : options.cursor ?? cursor,
            query: deferredQuery,
          }),
          reset ? getLeaderboardStats() : Promise.resolve(null),
          reset ? getLeaderboardEvents(18) : Promise.resolve(null),
        ]);
        if (seq !== requestSeq.current) return;
        setRows((current) => (reset ? page.users : [...current, ...page.users]));
        setCursor(page.nextCursor);
        setStatus(page.status);
        if (statsResult) setStats(statsResult.stats);
        if (eventsResult) setEvents(eventsResult);
        setLastRefreshed(new Date());
      } catch {
        if (seq !== requestSeq.current) return;
        setStatus("offline");
        if (reset) {
          setRows([]);
          setStats(EMPTY_STATS);
          setEvents([]);
        }
      } finally {
        if (seq === requestSeq.current) setLoading(false);
      }
    },
    [cursor, deferredQuery, platform, sort, windowValue]
  );

  const refreshLocal = useCallback(async () => {
    try {
      const summary = await invoke<LedgerSummary>("get_local_ledger");
      setLocalLedger(summary);
      setLocalError(false);
    } catch {
      setLocalError(true);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadCommunity({ reset: true });
    }, 220);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [windowValue, platform, sort, deferredQuery]);

  useEffect(() => {
    void refreshLocal();
  }, [refreshLocal]);

  const local = useMemo<LedgerSummary>(
    () => localLedger ?? { totalQuests: 0, totalMinutes: 0, totalOrbs: 0, entries: [] },
    [localLedger]
  );

  const saveHandle = async (event: React.FormEvent) => {
    event.preventDefault();
    const clean = handle.trim().toLowerCase();
    setHandleError(null);
    const isCurrentHandle = clean === handle.trim().toLowerCase();
    try {
      if (!isCurrentHandle) {
        setHandleStatus("checking");
        const availability = await checkLeaderboardHandle(clean);
        if (!availability.available) {
          setHandleError(availability.reason || "That handle is unavailable.");
          setHandleStatus("idle");
          return;
        }
      }
      setHandleStatus("saving");
      const result = await updateLeaderboardHandle(clean);
      if (!result.success) {
        setHandleError(result.error || "Failed to update handle.");
        setHandleStatus("idle");
        return;
      }
      setHandle(clean);
      setMachineUsername(clean);
      setLeaderboardOptIn(optedIn, clean);
      setHandleStatus("saved");
      window.setTimeout(() => setHandleStatus("idle"), 2200);
      void loadCommunity({ reset: true });
    } catch (error) {
      setHandleError(error instanceof Error ? error.message : "Failed to update handle.");
      setHandleStatus("idle");
    }
  };

  const toggleOptIn = async () => {
    if (!optedIn && !consentChecked) return;
    setOptInBusy(true);
    try {
      const next = !optedIn;
      setOptedIn(next);
      if (!next) setConsentChecked(false);
      setLeaderboardOptIn(next, handle);
      if (next) {
        await sendLeaderboardConsent().catch(() => undefined);
        void loadCommunity({ reset: true });
      }
    } finally {
      setOptInBusy(false);
    }
  };

  const recoverProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setRecoveryBusy(true);
    setRecoveryError(null);
    setRecoveryMessage(null);
    try {
      const result = await recoverLeaderboardIdentity({
        handle: recoveryHandle || handle,
        recoveryToken: recoveryKey,
      });
      if (!result.success) {
        setRecoveryError(result.error || "Profile recovery failed.");
        return;
      }
      const recovered = result.username || recoveryHandle || handle;
      setHandle(recovered);
      setRecoveryHandle(recovered);
      setMachineUsername(recovered);
      try {
        await invoke("rebind_identity_vault", {
          deviceId: getDeviceId(),
          erasureToken: getErasureToken(),
          machineUsername: recovered,
        });
      } catch {}
      setRecoveryMessage(`Recovered @${recovered}. Opt in to publish future sessions.`);
      void loadCommunity({ reset: true });
    } catch (error) {
      setRecoveryError(error instanceof Error ? error.message : "Profile recovery failed.");
    } finally {
      setRecoveryBusy(false);
    }
  };

  const recovHandleInvalid = (recoveryHandle || handle).trim().length < 3;

  const copyRecoveryKey = async () => {
    try {
      await navigator.clipboard.writeText(recoveryKeyValue);
      setRecoveryMessage("Recovery key copied. Store it somewhere safe.");
    } catch {
      setRecoveryError("Clipboard access was denied. Reveal the key and copy it manually.");
    }
  };

  return (
    <div className="space-y-4">
      <header className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="flex items-center gap-2 text-[18px] font-semibold tracking-tight text-[var(--text-primary)]">
              <Trophy className="h-4 w-4 text-[var(--text-secondary)]" />
              Leaderboard
            </h1>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.08em] ${
                status === "live"
                  ? "border-[var(--border-strong)] text-[var(--text-primary)]"
                  : "border-[var(--border-subtle)] text-[var(--text-tertiary)]"
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${status === "live" ? "live-dot bg-[var(--success)]" : "bg-[var(--text-tertiary)]"}`} />
              {status === "live" ? "Live" : status === "in_build" ? "In build" : status === "offline" ? "Offline" : "Syncing"}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
            Opt-in community rankings, live completions, and your private local vault.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            compact
            variant={privacyOpen ? "primary" : "secondary"}
            icon={<Shield className="h-3.5 w-3.5" />}
            onClick={() => setPrivacyOpen((value) => !value)}
          >
            {optedIn ? "Public identity" : "Privacy & opt-in"}
            {privacyOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </Button>
          <Button
            compact
            icon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />}
            disabled={loading}
            onClick={() => {
              void loadCommunity({ reset: true });
              void refreshLocal();
            }}
          >
            Refresh
          </Button>
        </div>
      </header>

      {privacyOpen && (
        <div className="surface-card rounded-[var(--window-radius)] border border-[var(--border-subtle)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[var(--text-secondary)]" />
              <span className="text-[12px] font-semibold text-[var(--text-primary)]">Privacy and identity</span>
            </div>
            <span className="font-mono text-[8.5px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
              Opt-in only · GDPR Art. 6(1)(a)
            </span>
          </div>

          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {optedIn ? (
                    <span className="h-2 w-2 rounded-full bg-[var(--success)]" />
                  ) : (
                    <Lock className="h-3.5 w-3.5 text-[var(--text-tertiary)]" />
                  )}
                  <span className="text-[11px] font-medium text-[var(--text-primary)]">
                    {optedIn ? "Community telemetry active" : "Community telemetry off"}
                  </span>
                </div>
                <Button
                  compact
                  variant={optedIn ? "danger" : "primary"}
                  disabled={optInBusy || (!optedIn && !consentChecked)}
                  onClick={() => void toggleOptIn()}
                >
                  {optedIn ? "Withdraw consent" : "Opt in"}
                </Button>
              </div>

              {!optedIn ? (
                <label className="flex items-start gap-2 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-2.5 text-[10px] leading-relaxed text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(event) => setConsentChecked(event.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[var(--text-primary)]"
                  />
                  <span>{consentText}</span>
                </label>
              ) : (
                <form onSubmit={saveHandle} className="space-y-1.5">
                  <label className="text-[9.5px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
                    Machine handle
                  </label>
                  <div className="flex gap-2">
                    <Input
                      value={handle}
                      onChange={(event) => {
                        setHandle(event.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""));
                        setHandleError(null);
                      }}
                      maxLength={24}
                      className="font-mono text-[11px]"
                      placeholder="lunar-xxxx"
                    />
                    <Button type="submit" compact disabled={handleStatus === "checking" || handleStatus === "saving"}>
                      {handleStatus === "checking" ? "Checking" : handleStatus === "saving" ? "Saving" : "Save"}
                    </Button>
                  </div>
                  {handleError && <p className="font-mono text-[9px] text-[var(--danger)]">{handleError}</p>}
                  {handleStatus === "saved" && (
                    <p className="flex items-center gap-1 font-mono text-[9px] text-[var(--success)]">
                      <ShieldCheck className="h-3 w-3" /> Handle verified and synced.
                    </p>
                  )}
                </form>
              )}

              <p className="text-[9.5px] leading-5 text-[var(--text-tertiary)]">
                Only your public handle, platform, quest totals, and completion metadata are shared. No Discord
                token, password, cookie, IP address, or device identifier is published.
              </p>
            </div>

            <div className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3">
              <ErasurePanel
                onErased={() => {
                  setOptedIn(false);
                  setConsentChecked(false);
                }}
              />
            </div>
          </div>

          <div className="mt-3 grid gap-3 border-t border-[var(--border-subtle)] pt-3 md:grid-cols-2">
            <div className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3">
              <div className="flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                <span className="text-[10.5px] font-medium text-[var(--text-primary)]">Recovery key</span>
              </div>
              <p className="mt-1 text-[9.5px] leading-4 text-[var(--text-tertiary)]">
                Keep this key somewhere safe. It is the only way to move an existing handle and quest history to a
                reinstalled device.
              </p>
              <div className="mt-2 flex gap-1.5">
                <Input
                  readOnly
                  value={showRecoveryKey ? recoveryKeyValue : "••••••••-••••-••••-••••-••••••••••••"}
                  className="font-mono text-[9px]"
                  aria-label="Leaderboard recovery key"
                />
                <Button
                  compact
                  variant="ghost"
                  icon={showRecoveryKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  onClick={() => setShowRecoveryKey((value) => !value)}
                >
                  {showRecoveryKey ? "Hide" : "Reveal"}
                </Button>
                <Button compact variant="secondary" icon={<Copy className="h-3.5 w-3.5" />} onClick={() => void copyRecoveryKey()}>
                  Copy
                </Button>
              </div>
            </div>

            <form
              onSubmit={recoverProfile}
              className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3"
            >
              <div className="text-[10.5px] font-medium text-[var(--text-primary)]">Reinstalled or moved device?</div>
              <p className="mt-1 text-[9.5px] leading-4 text-[var(--text-tertiary)]">
                Rebind your existing handle and quest history with the recovery key from the old install.
              </p>
              <div className="mt-2 space-y-1.5">
                <Input
                  value={recoveryHandle}
                  onChange={(event) => setRecoveryHandle(event.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""))}
                  maxLength={24}
                  placeholder="old handle"
                  className="font-mono text-[10px]"
                />
                <div className="flex gap-1.5">
                  <Input
                    value={recoveryKey}
                    onChange={(event) => setRecoveryKey(event.target.value.trim())}
                    placeholder="old recovery key"
                    className="font-mono text-[10px]"
                    type="password"
                  />
                  <Button type="submit" compact disabled={recoveryBusy || !recoveryKey.trim() || recovHandleInvalid}>
                    {recoveryBusy ? "Recovering" : "Recover"}
                  </Button>
                </div>
              </div>
              {recoveryError && <p className="mt-1.5 font-mono text-[9px] text-[var(--danger)]">{recoveryError}</p>}
              {recoveryMessage && <p className="mt-1.5 font-mono text-[9px] text-[var(--success)]">{recoveryMessage}</p>}
            </form>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-1">
          {[
            { id: "community" as const, label: "Community", icon: Globe2, count: stats.totalUsers },
            { id: "vault" as const, label: "Local vault", icon: HardDrive, count: local.entries.length },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex items-center gap-2 border-b-2 px-3 py-2 text-[11.5px] font-medium transition-colors ${
                tab === item.id
                  ? "border-[var(--text-primary)] text-[var(--text-primary)]"
                  : "border-transparent text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
              }`}
            >
              <item.icon className="h-3.5 w-3.5" />
              {item.label}
              <span className="rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-1.5 py-0.2 font-mono text-[8.5px] tabular-nums text-[var(--text-tertiary)]">
                {item.count}
              </span>
            </button>
          ))}
        </div>
        <span className="hidden font-mono text-[9px] text-[var(--text-tertiary)] sm:block">
          {lastRefreshed ? `Last synced ${lastRefreshed.toLocaleTimeString()}` : "Awaiting first sync"}
        </span>
      </div>

      {tab === "community" ? (
        <div className="space-y-3">
          <LeaderboardKpis stats={stats} status={status} />

          <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <SegmentedControl
                ariaLabel="Leaderboard window"
                value={windowValue}
                onChange={setWindowValue}
                options={[
                  { value: "all", label: "All time" },
                  { value: "30d", label: "30 days" },
                  { value: "7d", label: "7 days" },
                ]}
              />
              <SegmentedControl
                ariaLabel="Platform filter"
                value={platform}
                onChange={setPlatform}
                options={[
                  { value: "all", label: "All" },
                  { value: "desktop", label: "Desktop" },
                  { value: "extension", label: "Extension" },
                ]}
              />
            </div>
            <div className="flex w-full items-center gap-2 xl:w-auto">
              <SearchInput
                value={query}
                onChange={setQuery}
                placeholder="Search runner or game..."
                ariaLabel="Search community leaderboard"
                wrapperClassName="min-w-0 flex-1 xl:w-56"
              />
              <div className="w-[142px] shrink-0">
                <Select
                  value={sort}
                  onChange={(event) => setSort(event.target.value as LeaderboardSort)}
                  aria-label="Sort rankings"
                  className="w-full"
                >
                  <option value="orbs">Most orbs</option>
                  <option value="quests">Most quests</option>
                  <option value="minutes">Most time</option>
                </Select>
              </div>
            </div>
          </div>

          <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_340px]">
            <RankingsTable
              rows={rows}
              currentHandle={handle}
              loading={loading}
              hasMore={Boolean(cursor)}
              status={status}
              onLoadMore={() => void loadCommunity({ reset: false, cursor })}
              onRefresh={() => void loadCommunity({ reset: true })}
            />
            <EventFeed events={events} loading={loading && events.length === 0} />
          </div>
        </div>
      ) : (
        <LocalVault local={local} error={localError} />
      )}
    </div>
  );
};
