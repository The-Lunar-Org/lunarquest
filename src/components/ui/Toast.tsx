import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

export type ToastTone = "success" | "error" | "info";

export interface ToastMessage {
  id: string;
  message: string;
  tone: ToastTone;
}

export function useToasts() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const timers = useRef(new Map<string, number>());
  const sequence = useRef(0);

  const dismiss = useCallback((id: string) => {
    const timer = timers.current.get(id);
    if (timer) window.clearTimeout(timer);
    timers.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const push = useCallback(
    (message: string, tone: ToastTone = "success") => {
      sequence.current += 1;
      const id = `toast-${Date.now()}-${sequence.current}`;
      setToasts((current) => [...current.slice(-3), { id, message, tone }]);
      const timer = window.setTimeout(() => {
        timers.current.delete(id);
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
    className="pointer-events-none fixed bottom-9 right-4 z-[1200] flex w-[min(360px,calc(100vw-32px))] flex-col gap-2"
    aria-live="polite"
    aria-atomic="false"
  >
    {toasts.map((toast) => (
      <div
        key={toast.id}
        role="status"
        className="toast-enter pointer-events-auto flex items-start gap-2.5 rounded-[var(--control-radius)] border border-[var(--border-strong)] bg-[var(--surface-raised)] px-3 py-2.5 shadow-[0_18px_50px_rgba(0,0,0,.32)]"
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
      </div>
    ))}
  </div>
);
