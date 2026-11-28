import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

export type ToastTone = "success" | "error" | "info";

export interface ToastMessage {
  id: string;
  message: string;
  tone: ToastTone;
}

/** Identical notifications inside this window are collapsed into the existing toast. */
const TOAST_DEDUPE_WINDOW_MS = 5_000;

export function useToasts() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const timers = useRef(new Map<string, number>());
  const sequence = useRef(0);
  const recent = useRef(new Map<string, { id: string; at: number }>());

  const dismiss = useCallback((id: string) => {
    const timer = timers.current.get(id);
    if (timer) window.clearTimeout(timer);
    timers.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
    for (const [key, value] of recent.current) {
      if (value.id === id) recent.current.delete(key);
    }
  }, []);

  const push = useCallback(
    (message: string, tone: ToastTone = "success") => {
      const dedupeKey = `${tone}:${message}`;
      const now = Date.now();
      const previous = recent.current.get(dedupeKey);
      if (previous && now - previous.at < TOAST_DEDUPE_WINDOW_MS) {
        return previous.id;
      }

      sequence.current += 1;
      const id = `toast-${now}-${sequence.current}`;
      recent.current.set(dedupeKey, { id, at: now });
      // Keep the dedupe table bounded even in a long-running session.
      for (const [key, value] of recent.current) {
        if (now - value.at >= TOAST_DEDUPE_WINDOW_MS) recent.current.delete(key);
      }
      setToasts((current) => [...current.slice(-3), { id, message, tone }]);
      const timer = window.setTimeout(() => {
        timers.current.delete(id);
        const entry = recent.current.get(dedupeKey);
        if (entry?.id === id) recent.current.delete(dedupeKey);
        setToasts((current) => current.filter((toast) => toast.id !== id));
      }, 4200);
      timers.current.set(id, timer);
      return id;
    },
    []
  );

  useEffect(() => {
    const activeTimers = timers.current;
    return () => {
      activeTimers.forEach((timer) => window.clearTimeout(timer));
      activeTimers.clear();
    };
  }, []);

  return { toasts, push, dismiss };
}

interface ToastViewportProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastViewport: React.FC<ToastViewportProps> = ({ toasts, onDismiss }) => (
  <div
    className="toast-viewport pointer-events-none fixed bottom-9 right-4 z-[1200] flex w-[min(360px,calc(100vw-32px))] flex-col gap-2"
    aria-live="polite"
    aria-atomic="false"
  >
    {toasts.map((toast) => (
      <div
        key={toast.id}
        role="status"
        className="toast-enter pointer-events-auto relative flex items-start gap-2.5 overflow-hidden rounded-[var(--control-radius)] border border-[var(--border-strong)] bg-[var(--surface-raised)] px-3 py-2.5 shadow-[0_18px_50px_rgba(0,0,0,.32)]"
      >
        {toast.tone === "success" ? (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" />
        ) : toast.tone === "error" ? (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--danger)]" />
        ) : (
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
        )}
        <span className="min-w-0 flex-1 text-[11px] leading-5 text-[var(--text-primary)]">{toast.message}</span>
        <button
          type="button"
          aria-label="Dismiss notification"
          className="mt-0.5 text-[var(--text-tertiary)] transition-colors hover:text-[var(--text-primary)]"
          onClick={() => onDismiss(toast.id)}
        >
          <X className="h-3.5 w-3.5" />
        </button>
        <span
          aria-hidden="true"
          className="toast-progress absolute inset-x-0 bottom-0 h-px bg-[var(--text-tertiary)]/40"
        />
      </div>
    ))}
  </div>
);
