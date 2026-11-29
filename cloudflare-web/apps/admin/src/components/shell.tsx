import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { Empty } from "@/components/ui";
import { TextShimmer } from "@/components/motion";
import { useFocusTrap } from "@/components/useFocusTrap";
import { useOverlay } from "@/components/useOverlay";
import { ApiError } from "@/api/client";

/** Session-expired signal thrown upward to the shell. */
export class SessionExpired extends Error {
  constructor() {
    super("Session expired");
    this.name = "SessionExpired";
  }
}

/** Wrap section queries: 401s bubble to the login gate. */
export function guard(result: UseQueryResult<unknown, unknown>): UseQueryResult<unknown, unknown> {
  return result;
}

export function isSessionError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

/* ---------------------------------------------------------------- */
/* Section header                                                    */
/* ---------------------------------------------------------------- */

export function SectionHeader({
  kicker,
  title,
  description,
  children,
}: {
  kicker: string;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <div className="micro-label mb-1.5 text-ion">{kicker}</div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 max-w-2xl text-[13px] text-mute">{description}</p>
      </div>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* Refresh on-interval helper                                        */
/* ---------------------------------------------------------------- */

export function useAutoRefresh(intervalMs: number, enabled: boolean, refetch: () => void) {
  useEffect(() => {
    if (!enabled) return;
    const timer = window.setInterval(refetch, intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs, enabled, refetch]);
}

/* ---------------------------------------------------------------- */
/* Error / loading states for sections                               */
/* ---------------------------------------------------------------- */

export function SectionState({
  query,
  children,
}: {
  query: { isPending: boolean; isError: boolean; error: unknown };
  children: ReactNode;
}) {
  if (query.isPending) {
    return (
      <div className="panel grid place-items-center gap-3 py-24">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 1.1, ease: "linear" }}
          className="size-7 rounded-full border-2 border-line-2 border-t-ion"
        />
        <TextShimmer className="font-mono text-[10px] uppercase tracking-[0.2em]">Querying D1</TextShimmer>
      </div>
    );
  }
  if (query.isError) {
    if (isSessionError(query.error)) {
      throw new SessionExpired();
    }
    return <Empty title="Edge request failed" text={query.error instanceof Error ? query.error.message : "Unknown error"} />;
  }
  return <>{children}</>;
}

/* ---------------------------------------------------------------- */
/* Command palette                                                   */
/* ---------------------------------------------------------------- */

export interface PaletteAction {
  id: string;
  label: string;
  detail: string;
  kbd?: string;
  icon: ReactNode;
  run: () => void;
}

export function CommandPalette({
  open,
  onClose,
  actions,
}: {
  open: boolean;
  onClose: () => void;
  actions: PaletteAction[];
}) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);
  useOverlay("palette", open);
  useFocusTrap(panelRef, open, "palette");
  const filtered = useMemo(() => {
    const normalized = query.toLowerCase();
    return actions.filter((action) => `${action.label} ${action.detail}`.toLowerCase().includes(normalized));
  }, [actions, query]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setIndex(0);
    }
  }, [open]);

  useEffect(() => setIndex(0), [query]);

  const commit = (action: PaletteAction | undefined) => {
    if (!action) return;
    onClose();
    action.run();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[70] flex items-start justify-center bg-black/60 p-6 pt-[14vh] backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            initial={{ opacity: 0, scale: 0.98, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -6 }}
            transition={{ type: "spring", bounce: 0.2, duration: 0.35 }}
            onClick={(event) => event.stopPropagation()}
            className="panel w-full max-w-xl overflow-hidden shadow-2xl shadow-black/60"
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setIndex((current) => (filtered.length ? (current + 1) % filtered.length : 0));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setIndex((current) => (filtered.length ? (current - 1 + filtered.length) % filtered.length : 0));
              } else if (event.key === "Enter") {
                event.preventDefault();
                commit(filtered[index]);
              }
            }}
          >
            <div className="flex items-center gap-3 border-b border-line px-4">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-faint">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-4-4" />
              </svg>
              <input
                data-autofocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Run a command…"
                className="w-full bg-transparent py-3.5 text-sm text-ink outline-none placeholder:text-faint"
              />
              <kbd className="rounded border border-line-2 bg-white/[0.03] px-1.5 py-0.5 font-mono text-[10px] text-faint">esc</kbd>
            </div>
            <div className="max-h-80 overflow-y-auto p-1.5">
              {filtered.length === 0 && <div className="px-3 py-6 text-center text-xs text-mute">No matching commands.</div>}
              {filtered.map((action, position) => (
                <button
                  key={action.id}
                  type="button"
                  role="option"
                  aria-selected={position === index}
                  onMouseEnter={() => setIndex(position)}
                  onClick={() => commit(action)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] transition-colors ${
                    position === index ? "bg-ion-2/20 text-ink" : "text-ink-2"
                  }`}
                >
                  <span className={position === index ? "text-ion" : "text-faint"}>{action.icon}</span>
                  <span className="flex-1">
                    <span className="font-medium">{action.label}</span>
                    <span className="ml-2 text-xs text-mute">{action.detail}</span>
                  </span>
                  {action.kbd && <kbd className="rounded border border-line-2 bg-white/[0.03] px-1.5 py-0.5 font-mono text-[10px] text-faint">{action.kbd}</kbd>}
                </button>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Shared hook so sections can invalidate every mission-control query. */
export function useRefreshAll() {
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries();
}
