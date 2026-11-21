import { useCallback, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { api, post } from "@/api/client";
import { AppProvider, useApp } from "@/hooks/useApp";
import { CommandPalette, isSessionError, type PaletteAction } from "@/components/shell";
import { Pill } from "@/components/ui";

import OverviewSection from "@/sections/Overview";
import MembersSection from "@/sections/Members";
import AbuseSection from "@/sections/Abuse";
import AuditSection from "@/sections/Audit";
import SupportSection from "@/sections/Support";
import ModerationSection from "@/sections/Moderation";
import CatalogSection from "@/sections/Catalog";
import ReleaseSection from "@/sections/Release";

/* ---------------------------------------------------------------- */
/* Icons                                                             */
/* ---------------------------------------------------------------- */

function icon(children: React.ReactNode) {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}
const OverviewIcon = () => icon(<><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>);
const MembersIcon = () => icon(<><circle cx="9" cy="8" r="3" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" /><path d="M16 4a3 3 0 0 1 0 6M18 14c2 .8 3 2.8 3 5" /></>);
const BanIcon = () => icon(<><circle cx="12" cy="12" r="9" /><path d="m5.6 5.6 12.8 12.8" /></>);
const AuditIcon = () => icon(<><path d="M6 3h9l4 4v14H6z" /><path d="M15 3v4h4M9 12h7M9 16h7M9 8h2" /></>);
const SupportIcon = () => icon(<><path d="M4 5h16v12H7l-3 3V5Z" /><path d="M8 9h8M8 13h5" /></>);
const ShieldIcon = () => icon(<><path d="M12 3 20 6v6c0 4.5-3.4 7.7-8 9-4.6-1.3-8-4.5-8-9V6l8-3Z" /><path d="m8.5 12 2.2 2.2 4.8-4.8" /></>);
const GridIcon = () => icon(<><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" /></>);
const ReleaseIcon = () => icon(<><path d="M12 3v12m0 0 4-4m-4 4-4-4" /><path d="M4 17v3h16v-3" /></>);
const RefreshIcon = () => icon(<><path d="M20 11a8 8 0 0 0-14.8-4M4 4v5h5M4 13a8 8 0 0 0 14.8 4M20 20v-5h-5" /></>);
const LockIcon = () => icon(<><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>);
const CommandIcon = () => icon(<path d="M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6Z" />);
const DownloadIcon = () => icon(<><path d="M12 3v12m0 0 4-4m-4 4-4-4" /><path d="M4 17v3h16v-3" /></>);


type SectionId = "overview" | "members" | "abuse" | "audit" | "support" | "moderation" | "catalog" | "release";

const SECTIONS: { id: SectionId; label: string; kicker: string; icon: React.ReactNode; kbd: string }[] = [
  { id: "overview", label: "Overview", kicker: "Mission Overview", icon: <OverviewIcon />, kbd: "⌘1" },
  { id: "members", label: "Members & Telemetry", kicker: "Member Directory", icon: <MembersIcon />, kbd: "⌘2" },
  { id: "abuse", label: "Abuse & Bans", kicker: "Bans & Protection", icon: <BanIcon />, kbd: "⌘3" },
  { id: "audit", label: "Audit Log", kicker: "Immutable Audit Trail", icon: <AuditIcon />, kbd: "⌘4" },
  { id: "support", label: "Support & Requests", kicker: "Triage Queue", icon: <SupportIcon />, kbd: "⌘5" },
  { id: "moderation", label: "Leaderboard Moderation", kicker: "Moderation Ledger", icon: <ShieldIcon />, kbd: "⌘6" },
  { id: "catalog", label: "Detectable Catalog", kicker: "Edge Mirror Verification", icon: <GridIcon />, kbd: "⌘7" },
  { id: "release", label: "Release Config", kicker: "Version Surfaces", icon: <ReleaseIcon />, kbd: "⌘8" },
];

/* ---------------------------------------------------------------- */
/* Login gate                                                        */
/* ---------------------------------------------------------------- */

function LoginGate({ onAuthed }: { onAuthed: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const login = useMutation({
    mutationFn: () => post("/api/admin/login", { password }),
    onSuccess: () => {
      setPassword("");
      onAuthed();
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Authentication failed");
      setPassword("");
    },
  });

  return (
    <main className="grid min-h-full place-items-center p-6">
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: "easeOut" }} className="grid w-full max-w-4xl gap-10 md:grid-cols-[1.1fr_1fr] md:items-center">
        <div>
          <div className="micro-label mb-3 flex items-center gap-2">
            <i className="dot-live size-[7px] rounded-full bg-warn" /> Isolated admin host · authentication required
          </div>
          <h1 className="text-[44px] font-semibold leading-[1.05] tracking-tight">
            Mission
            <br />
            <span className="text-ion">control.</span>
          </h1>
          <p className="mt-4 max-w-md text-[13.5px] leading-relaxed text-mute">
            Restricted surface for community moderation, real-time telemetry, support triage, and release configuration.
            The console does not load until the edge verifies an HttpOnly session.
          </p>
          <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[11.5px] text-mute">
            <span className="flex items-center gap-1.5">{icon(<><path d="M12 3 20 6v6c0 4.5-3.4 7.7-8 9-4.6-1.3-8-4.5-8-9V6l8-3Z" /></>)} Host-isolated API</span>
            <span className="flex items-center gap-1.5">{icon(<><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>)} HttpOnly session</span>
            <span className="flex items-center gap-1.5">{icon(<><path d="M3 12h4l2-6 4 12 2-6h6" /></>)} Rate-limited login</span>
          </div>
        </div>

        <form
          className="panel p-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (!password || pending) return;
            setError("");
            setPending(true);
            login.mutate(undefined, { onSettled: () => setPending(false) });
          }}
        >
          <div className="micro-label mb-1 flex items-center justify-between">
            <span>Operator sign-in</span>
            <span>01</span>
          </div>
          <label htmlFor="password" className="mb-2 block text-[13px] font-medium text-ink-2">
            Administrator key
          </label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            autoFocus
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Enter administrator key"
            className="w-full rounded-lg border border-line-2 bg-void/60 px-3.5 py-2.5 font-mono text-sm text-ink outline-none transition-colors placeholder:text-faint focus:border-ion/50"
          />
          <button
            type="submit"
            disabled={pending || !password}
            className="mt-3 w-full rounded-lg border border-transparent bg-ion-2 py-2.5 text-sm font-medium text-white transition-all hover:bg-ion disabled:cursor-not-allowed disabled:opacity-40"
          >
            {pending ? "Verifying…" : "Authenticate"}
          </button>
          {error && <p className="mt-2.5 text-xs text-danger" role="status">{error}</p>}
          <div className="mt-5 flex items-center justify-between border-t border-line pt-3 font-mono text-[10px] uppercase tracking-widest text-faint">
            <span>Server-side verification</span>
            <span>CSRF required for writes</span>
          </div>
        </form>
      </motion.div>
    </main>
  );
}

/* ---------------------------------------------------------------- */
/* Shell                                                             */
/* ---------------------------------------------------------------- */

function Dashboard({ onSessionLost }: { onSessionLost: (message: string) => void }) {
  const queryClient = useQueryClient();
  const { toast, confirm } = useApp();
  const [section, setSection] = useState<SectionId>("overview");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [clock, setClock] = useState(() => new Date());

  const health = useQuery({
    queryKey: ["health"],
    queryFn: () => api<{ latencyMs: number; counts: Record<string, number> }>("/api/admin/health"),
    refetchInterval: 30_000,
    retry: (count, error) => !isSessionError(error) && count < 2,
  });

  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (health.isError && isSessionError(health.error)) onSessionLost("Session expired. Authenticate again.");
  }, [health.isError, health.error, onSessionLost]);

  const refreshAll = useCallback(() => void queryClient.invalidateQueries(), [queryClient]);

  const logout = useMutation({
    mutationFn: () => post("/api/admin/logout"),
    onSuccess: () => onSessionLost("Session locked."),
    onError: () => toast("Session lock request failed.", "danger"),
  });

  const panicRevoke = useMutation({
    mutationFn: () => post("/api/admin/sessions/revoke-all"),
    onSuccess: () => onSessionLost("All admin sessions revoked. Sign in again."),
    onError: () => toast("Panic revoke failed.", "danger"),
  });

  const paletteActions = useMemo<PaletteAction[]>(() => {
    const nav = SECTIONS.map((entry) => ({
      id: `nav-${entry.id}`,
      label: entry.label,
      detail: entry.kicker,
      kbd: entry.kbd,
      icon: entry.icon,
      run: () => setSection(entry.id),
    }));
    return [
      ...nav,
      { id: "refresh", label: "Refresh All Data", detail: "Query D1 and edge endpoints", icon: <RefreshIcon />, run: refreshAll },
      {
        id: "snapshot",
        label: "Export D1 Snapshot",
        detail: "Full JSON backup of operational state",
        icon: <DownloadIcon />,
        run: () => void exportSnapshot(toast),
      },
      { id: "lock", label: "Lock Session", detail: "Sign out and clear session state", icon: <LockIcon />, run: () => confirm({
        title: "Lock mission control",
        body: "End this browser session? The next request will require the administrator key again.",
        actionLabel: "Lock session",
        run: () => logout.mutate(),
      }) },
    ];
  }, [refreshAll, confirm, logout, toast]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const modifier = event.metaKey || event.ctrlKey;
      if (modifier && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen(true);
      } else if (modifier && /^[1-8]$/.test(event.key)) {
        event.preventDefault();
        setSection(SECTIONS[Number(event.key) - 1].id);
      } else if (event.key === "Escape") {
        setPaletteOpen(false);
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);

  const active = SECTIONS.find((entry) => entry.id === section)!;
  const latency = health.data?.latencyMs;

  return (
    <div className="flex min-h-full">
      {/* Command rail */}
      <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r border-line bg-base/80 backdrop-blur">
        <div className="flex items-center gap-2.5 border-b border-line px-4 py-4">
          <img src="/lunar-mark.svg" alt="" width="20" height="20" />
          <div className="flex-1 leading-tight">
            <div className="text-[13px] font-bold tracking-[0.16em]">LUNARQUEST</div>
            <div className="micro-label">Mission Control</div>
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="micro-label mb-2">Command rail</div>
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-ok">
            <i className="dot-live size-[6px] rounded-full bg-ok" /> Authenticated
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-4">
          {SECTIONS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => setSection(entry.id)}
              className={`group relative flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] transition-colors ${
                section === entry.id ? "text-white" : "text-mute hover:bg-white/[0.04] hover:text-ink-2"
              }`}
            >
              {section === entry.id && <motion.span layoutId="rail-active" className="absolute inset-0 rounded-lg bg-ion-2/15 ring-1 ring-inset ring-ion-2/40" transition={{ type: "spring", bounce: 0.2, duration: 0.45 }} />}
              <span className={`relative z-10 ${section === entry.id ? "text-ion" : "text-faint group-hover:text-mute"}`}>{entry.icon}</span>
              <span className="relative z-10 flex-1 text-left">{entry.label}</span>
              <kbd className="relative z-10 font-mono text-[9.5px] text-faint">{entry.kbd}</kbd>
            </button>
          ))}
        </nav>
        <div className="border-t border-line px-4 py-3">
          <div className="micro-label mb-1.5">Cloudflare D1</div>
          <div className="flex items-center justify-between font-mono text-[10.5px]">
            <span className="flex items-center gap-1.5 text-ok"><i className="dot-live size-[6px] rounded-full bg-ok" /> D1 connected</span>
            <span className={latency && latency > 400 ? "text-warn" : "text-mute"}>{latency ? `${latency} ms` : "—"}</span>
          </div>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex items-center gap-4 border-b border-line bg-base/85 px-6 py-3 backdrop-blur-md">
          <div>
            <div className="micro-label text-ion">{active.kicker}</div>
            <div className="font-mono text-[10.5px] text-mute">
              {clock.toLocaleString([], { weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
              {" · "}
              {latency ? `D1 ${latency} ms` : "connecting"}
            </div>
          </div>
          <div className="flex-1" />
          <Pill tone="ok" live>Authenticated</Pill>
          <button type="button" onClick={() => setPaletteOpen(true)} title="Quick actions (⌘K)" className="rounded-lg border border-line-2 bg-white/[0.04] p-1.5 text-mute transition-colors hover:text-ink">
            <CommandIcon />
          </button>
          <button
            type="button"
            onClick={() => confirm({ title: "Lock mission control", body: "End this browser session? The next request will require the administrator key again.", actionLabel: "Lock session", run: () => logout.mutate() })}
            title="Lock admin session"
            className="rounded-lg border border-line-2 bg-white/[0.04] p-1.5 text-mute transition-colors hover:text-ink"
          >
            <LockIcon />
          </button>
          <button
            type="button"
            onClick={() => confirm({ title: "Revoke every admin session", body: "This invalidates all admin cookies, including this one, and increments the D1 session epoch. You must sign in again.", actionLabel: "Revoke all", danger: true, run: () => panicRevoke.mutate() })}
            className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-1.5 text-[12px] font-medium text-danger transition-colors hover:bg-danger/20"
          >
            Panic: Revoke Sessions
          </button>
        </header>

        <main className="flex-1 p-6" tabIndex={-1}>
          {section === "overview" && <OverviewSection onNavigate={setSection} />}
          {section === "members" && <MembersSection />}
          {section === "abuse" && <AbuseSection />}
          {section === "audit" && <AuditSection />}
          {section === "support" && <SupportSection />}
          {section === "moderation" && <ModerationSection />}
          {section === "catalog" && <CatalogSection />}
          {section === "release" && <ReleaseSection />}
        </main>

        <footer className="flex items-center gap-4 border-t border-line px-6 py-2.5 font-mono text-[10.5px] text-mute">
          <span className="flex items-center gap-1.5"><i className="dot-live size-[6px] rounded-full bg-ok" /> Authenticated / Edge Control</span>
          <span>Synced {clock.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
          <span className="flex-1" />
          <button type="button" onClick={() => void exportSnapshot(toast)} className="transition-colors hover:text-ink-2">Export JSON</button>
          <span className="text-faint">ZERO CREDENTIALS IN CLIENT CODE</span>
        </footer>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} actions={paletteActions} />
    </div>
  );
}

async function exportSnapshot(toast: (message: string, tone?: "info" | "ok" | "danger") => void) {
  try {
    const payload = await api<{ snapshot: unknown }>("/api/admin/snapshot");
    downloadFile("lunarquest-d1-snapshot.json", "application/json", JSON.stringify(payload.snapshot, null, 2));
    toast("D1 snapshot exported.", "ok");
  } catch (error) {
    toast(error instanceof Error ? error.message : "Snapshot failed.", "danger");
  }
}

function downloadFile(name: string, type: string, content: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/* ---------------------------------------------------------------- */
/* Root                                                              */
/* ---------------------------------------------------------------- */

function Root() {
  const queryClient = useQueryClient();
  const session = useQuery({
    queryKey: ["session"],
    queryFn: () => api<{ success: boolean }>("/api/admin/session"),
    retry: false,
    refetchOnWindowFocus: false,
  });
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [banner, setBanner] = useState("");

  useEffect(() => {
    if (session.isSuccess) setAuthed(true);
    else if (session.isError) setAuthed(false);
  }, [session.isSuccess, session.isError]);

  if (authed === null) {
    return (
      <main className="grid min-h-full place-items-center">
        <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1.1, ease: "linear" }} className="size-8 rounded-full border-2 border-line-2 border-t-ion" />
      </main>
    );
  }

  return authed ? (
    <Dashboard
      key={banner}
      onSessionLost={(message) => {
        setBanner(message);
        setAuthed(false);
        void queryClient.removeQueries();
      }}
    />
  ) : (
    <div className="min-h-full">
      {banner && <div className="border-b border-warn/30 bg-warn/10 px-4 py-2 text-center text-xs text-warn">{banner}</div>}
      <LoginGate onAuthed={() => { setBanner(""); setAuthed(true); void queryClient.invalidateQueries(); }} />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Root />
    </AppProvider>
  );
}
