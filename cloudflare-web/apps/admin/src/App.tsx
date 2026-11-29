import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { api, post } from "@/api/client";
import { AppProvider, useApp } from "@/hooks/useApp";
import { CommandPalette, isSessionError, type PaletteAction } from "@/components/shell";
import { Pill } from "@/components/ui";
import { EdgePulse, OrbitBoot, BorderTrail } from "@/components/motion";
import { useFocusTrap } from "@/components/useFocusTrap";
import { useOverlay } from "@/components/useOverlay";
import { isTopOverlay } from "@/components/overlay";

import OverviewSection from "@/sections/Overview";
import MembersSection from "@/sections/Members";
import AbuseSection from "@/sections/Abuse";
import AuditSection from "@/sections/Audit";
import SupportSection from "@/sections/Support";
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
const GridIcon = () => icon(<><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" /></>);
const ReleaseIcon = () => icon(<><path d="M12 3v12m0 0 4-4m-4 4-4-4" /><path d="M4 17v3h16v-3" /></>);
const RefreshIcon = () => icon(<><path d="M20 11a8 8 0 0 0-14.8-4M4 4v5h5M4 13a8 8 0 0 0 14.8 4M20 20v-5h-5" /></>);
const LockIcon = () => icon(<><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>);
const CommandIcon = () => icon(<path d="M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6Z" />);
const DownloadIcon = () => icon(<><path d="M12 3v12m0 0 4-4m-4 4-4-4" /><path d="M4 17v3h16v-3" /></>);


type SectionId = "overview" | "members" | "abuse" | "audit" | "support" | "catalog" | "release";

const SECTIONS: { id: SectionId; label: string; kicker: string; icon: React.ReactNode; kbd: string }[] = [
  { id: "overview", label: "Overview", kicker: "Mission Overview", icon: <OverviewIcon />, kbd: "⌘1" },
  { id: "members", label: "Members & Telemetry", kicker: "Member Directory", icon: <MembersIcon />, kbd: "⌘2" },
  { id: "abuse", label: "Abuse & Bans", kicker: "Bans & Protection", icon: <BanIcon />, kbd: "⌘3" },
  { id: "audit", label: "Audit Log", kicker: "Immutable Audit Trail", icon: <AuditIcon />, kbd: "⌘4" },
  { id: "support", label: "Support & Requests", kicker: "Triage Queue", icon: <SupportIcon />, kbd: "⌘5" },
  { id: "catalog", label: "Detectable Catalog", kicker: "Edge Mirror Verification", icon: <GridIcon />, kbd: "⌘6" },
  { id: "release", label: "Release Config", kicker: "Version Surfaces", icon: <ReleaseIcon />, kbd: "⌘7" },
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
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="w-full max-w-sm"
      >
        <form
          className="panel relative overflow-hidden p-7 text-center"
          onSubmit={(event) => {
            event.preventDefault();
            if (!password || pending) return;
            setError("");
            setPending(true);
            login.mutate(undefined, { onSettled: () => setPending(false) });
          }}
        >
          <BorderTrail duration={9} />
          <div className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-40 w-40 rounded-full bg-ion-2/20 blur-3xl" />
          <div className="relative mx-auto mb-4 grid size-14 place-items-center">
            <OrbitBoot size={56} />
          </div>

          <h1 className="text-xl font-semibold tracking-tight text-ink">
            Mission Control
          </h1>
          <p className="mt-1 text-xs text-mute">
            Enter administrator key to continue
          </p>

          <div className="mt-6 text-left">
            <label htmlFor="password" className="sr-only">
              Administrator key
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              autoFocus
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Administrator key"
              className="w-full rounded-lg border border-line-2 bg-void/60 px-3.5 py-2.5 font-mono text-sm text-ink outline-none transition-colors placeholder:text-faint focus:border-ion/50"
            />
            <button
              type="submit"
              disabled={pending || !password}
              className="mt-3.5 w-full rounded-lg border border-transparent bg-ion-2 py-2.5 text-sm font-medium text-white transition-all hover:bg-ion disabled:cursor-not-allowed disabled:opacity-40"
            >
              {pending ? "Verifying…" : "Sign In"}
            </button>
            {error && (
              <p className="mt-3 text-center text-xs text-danger" role="status">
                {error}
              </p>
            )}
          </div>
        </form>
      </motion.div>
    </main>
  );
}

const MenuIcon = () => icon(<><path d="M4 7h16M4 12h16M4 17h16" /></>);

/* ---------------------------------------------------------------- */
/* Navigation (shared by desktop rail and mobile drawer)             */
/* ---------------------------------------------------------------- */

function RailNav({
  active,
  onSelect,
  idPrefix = "rail",
  className = "",
}: {
  active: SectionId;
  onSelect: (id: SectionId) => void;
  idPrefix?: string;
  className?: string;
}) {
  return (
    <nav className={`space-y-0.5 px-2 pb-4 ${className}`}>
      {SECTIONS.map((entry) => (
        <button
          key={entry.id}
          type="button"
          onClick={() => onSelect(entry.id)}
          className={`group relative flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] transition-colors ${
            active === entry.id ? "text-white" : "text-mute hover:bg-white/[0.04] hover:text-ink-2"
          }`}
        >
          {active === entry.id && (
            <motion.span
              layoutId={`${idPrefix}-active`}
              className="absolute inset-0 rounded-lg bg-ion-2/15 ring-1 ring-inset ring-ion-2/40"
              transition={{ type: "spring", bounce: 0.2, duration: 0.45 }}
            />
          )}
          <span className={`relative z-10 ${active === entry.id ? "text-ion" : "text-faint group-hover:text-mute"}`}>{entry.icon}</span>
          <span className="relative z-10 flex-1 text-left">{entry.label}</span>
          <kbd className="relative z-10 font-mono text-[9.5px] text-faint">{entry.kbd}</kbd>
        </button>
      ))}
    </nav>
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
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const drawerRef = useRef<HTMLElement>(null);
  useOverlay("drawer", mobileNavOpen);
  useFocusTrap(drawerRef, mobileNavOpen, "drawer");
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
      {
        id: "panic",
        label: "Revoke All Admin Sessions",
        detail: "Panic: invalidate every admin cookie",
        icon: <BanIcon />,
        run: () => confirm({
          title: "Revoke every admin session",
          body: "This invalidates all admin cookies, including this one, and increments the D1 session epoch. You must sign in again.",
          actionLabel: "Revoke all",
          danger: true,
          run: () => panicRevoke.mutate(),
        }),
      },
      { id: "lock", label: "Lock Session", detail: "Sign out and clear session state", icon: <LockIcon />, run: () => confirm({
        title: "Lock mission control",
        body: "End this browser session? The next request will require the administrator key again.",
        actionLabel: "Lock session",
        run: () => logout.mutate(),
      }) },
    ];
  }, [refreshAll, confirm, logout, panicRevoke, toast]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const modifier = event.metaKey || event.ctrlKey;
      if (modifier && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen(true);
      } else if (modifier && /^[1-7]$/.test(event.key)) {
        event.preventDefault();
        setSection(SECTIONS[Number(event.key) - 1].id);
        setMobileNavOpen(false);
      } else if (event.key === "Escape") {
        if (isTopOverlay("palette")) setPaletteOpen(false);
        else if (isTopOverlay("drawer")) setMobileNavOpen(false);
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);

  const active = SECTIONS.find((entry) => entry.id === section)!;
  const latency = health.data?.latencyMs;

  return (
    <>
      <div id="mc-shell" className="flex min-h-full">
      <a
        href="#mission-main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-[80] focus:rounded-lg focus:bg-ion-2 focus:px-3 focus:py-1.5 focus:text-sm focus:text-white"
      >
        Skip to content
      </a>

      {/* Command rail */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-line bg-base/80 backdrop-blur lg:flex">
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
        <RailNav active={section} onSelect={setSection} className="scroll-fade-y flex-1 overflow-y-auto" />
        <div className="border-t border-line px-4 py-3">
          <div className="micro-label mb-1.5">Cloudflare D1</div>
          <div className="flex items-center justify-between font-mono text-[10.5px]">
            <span className="flex items-center gap-1.5 text-ok"><i className="dot-live size-[6px] rounded-full bg-ok" /> D1 connected</span>
            <span className="flex items-center gap-2">
              <EdgePulse bars={5} />
              <span className={latency && latency > 400 ? "text-warn" : "text-mute"}>{latency ? `${latency} ms` : "—"}</span>
            </span>
          </div>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex items-center gap-2 border-b border-line bg-base/85 px-3 py-3 backdrop-blur-md sm:gap-4 sm:px-6">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open navigation"
            className="rounded-lg border border-line-2 bg-white/[0.04] p-1.5 text-mute transition-colors hover:text-ink lg:hidden"
          >
            <MenuIcon />
          </button>
          <div className="min-w-0">
            <div className="micro-label truncate text-ion">{active.kicker}</div>
            <div className="font-mono text-[10.5px] text-mute">
              {clock.toLocaleString([], { weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
              {" · "}
              {latency ? `D1 ${latency} ms` : "connecting"}
            </div>
          </div>
          <div className="flex-1" />
          <div className="hidden sm:block">
            <Pill tone="ok" live>Authenticated</Pill>
          </div>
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
            className="hidden rounded-lg border border-danger/30 bg-danger/10 px-3 py-1.5 text-[12px] font-medium text-danger transition-colors hover:bg-danger/20 md:inline-flex"
          >
            Panic: Revoke Sessions
          </button>
        </header>

        <main id="mission-main" className="flex-1 p-3 sm:p-6" tabIndex={-1}>
          {section === "overview" && <OverviewSection onNavigate={setSection} />}
          {section === "members" && <MembersSection />}
          {section === "abuse" && <AbuseSection />}
          {section === "audit" && <AuditSection />}
          {section === "support" && <SupportSection />}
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
      </div>

      <AnimatePresence>
        {mobileNavOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[65] bg-black/70 backdrop-blur-sm lg:hidden"
            onClick={() => setMobileNavOpen(false)}
          >
            <motion.aside
              ref={drawerRef}
              role="dialog"
              aria-modal="true"
              aria-label="Navigation"
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: "spring", bounce: 0.15, duration: 0.35 }}
              onClick={(event) => event.stopPropagation()}
              className="flex h-full w-[286px] flex-col border-r border-line bg-base"
            >
              <div className="flex items-center gap-2.5 border-b border-line px-4 py-4">
                <img src="/lunar-mark.svg" alt="" width="20" height="20" />
                <div className="flex-1 leading-tight">
                  <div className="text-[13px] font-bold tracking-[0.16em]">LUNARQUEST</div>
                  <div className="micro-label">Mission Control</div>
                </div>
                <button
                  type="button"
                  data-autofocus
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close navigation"
                  className="rounded p-1 text-mute transition-colors hover:bg-white/5 hover:text-ink"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m5 5 14 14M19 5 5 19" /></svg>
                </button>
              </div>
              <div className="flex items-center gap-2 px-4 py-3 font-mono text-[10px] uppercase tracking-widest text-ok">
                <i className="dot-live size-[6px] rounded-full bg-ok" /> Authenticated
              </div>
              <RailNav
                active={section}
                idPrefix="drawer"
                onSelect={(id) => {
                  setSection(id);
                  setMobileNavOpen(false);
                }}
                className="scroll-fade-y flex-1 overflow-y-auto pt-1"
              />
              <button
                type="button"
                onClick={() =>
                  confirm({
                    title: "Revoke every admin session",
                    body: "This invalidates all admin cookies, including this one, and increments the D1 session epoch. You must sign in again.",
                    actionLabel: "Revoke all",
                    danger: true,
                    run: () => panicRevoke.mutate(),
                  })
                }
                className="mx-3 mb-3 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-[12px] font-medium text-danger transition-colors hover:bg-danger/20"
              >
                Revoke all sessions
              </button>
              <div className="border-t border-line px-4 py-3">
                <div className="micro-label mb-1.5">Cloudflare D1</div>
                <div className="flex items-center justify-between font-mono text-[10.5px]">
                  <span className="flex items-center gap-1.5 text-ok"><i className="dot-live size-[6px] rounded-full bg-ok" /> Connected</span>
                  <span className={latency && latency > 400 ? "text-warn" : "text-mute"}>{latency ? `${latency} ms` : "—"}</span>
                </div>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} actions={paletteActions} />
    </>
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

function hasSessionHint(): boolean {
  // The session cookie is HttpOnly; the readable CSRF cookie is a safe hint that
  // a session may exist. Skipping the probe on a cold visit avoids a guaranteed 401.
  return ["__Host-lq_admin_csrf", "lq_admin_csrf"].some((name) =>
    new RegExp(`(?:^|;\\s*)${name}=`).test(document.cookie)
  );
}

function Root() {
  const queryClient = useQueryClient();
  const [sessionHint] = useState(hasSessionHint);
  const session = useQuery({
    queryKey: ["session"],
    queryFn: () => api<{ success: boolean }>("/api/admin/session"),
    retry: false,
    refetchOnWindowFocus: false,
    enabled: sessionHint,
  });
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [banner, setBanner] = useState("");

  useEffect(() => {
    if (!sessionHint) {
      setAuthed(false);
      return;
    }
    if (session.isSuccess) setAuthed(true);
    else if (session.isError) setAuthed(false);
  }, [sessionHint, session.isSuccess, session.isError]);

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
