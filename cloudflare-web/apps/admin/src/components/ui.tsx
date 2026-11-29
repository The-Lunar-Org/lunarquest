import { useEffect, useRef, type ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { AnimatedNumber, BorderTrail, Sparkline, SpotlightCard } from "@/components/motion";
import { useFocusTrap } from "@/components/useFocusTrap";
import { useOverlay } from "@/components/useOverlay";
import { isTopOverlay } from "@/components/overlay";

/* ---------------------------------------------------------------- */
/* Panel                                                             */
/* ---------------------------------------------------------------- */

function CornerTicks() {
  return (
    <>
      <span className="corner-tick left-2 top-2 border-l border-t" />
      <span className="corner-tick right-2 top-2 border-r border-t" />
      <span className="corner-tick bottom-2 left-2 border-b border-l" />
      <span className="corner-tick bottom-2 right-2 border-b border-r" />
    </>
  );
}

export function Panel({
  label,
  title,
  actions,
  children,
  className = "",
  tone,
  trail = false,
  marks = true,
}: {
  label?: string;
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  tone?: "ok" | "warn" | "danger";
  trail?: boolean;
  marks?: boolean;
}) {
  return (
    <section className={`panel relative overflow-hidden ${className}`}>
      {marks && <CornerTicks />}
      {trail && <BorderTrail />}
      {(label || title || actions) && (
        <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div>
            {label && <div className="micro-label mb-1.5">{label}</div>}
            {title && <h2 className="text-[17px] font-semibold tracking-tight">{title}</h2>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      {tone && <div className={`h-px w-full ${tone === "ok" ? "bg-ok/40" : tone === "warn" ? "bg-warn/40" : "bg-danger/40"}`} />}
      <div>{children}</div>
    </section>
  );
}


/* ---------------------------------------------------------------- */
/* Status pill                                                       */
/* ---------------------------------------------------------------- */

export type Tone = "ok" | "warn" | "danger" | "muted" | "info" | "live";

const TONE_CLASS: Record<Tone, string> = {
  ok: "text-ok border-ok/30 bg-ok/10",
  warn: "text-warn border-warn/30 bg-warn/10",
  danger: "text-danger border-danger/30 bg-danger/10",
  muted: "text-mute border-line-2 bg-white/[0.03]",
  info: "text-ion border-ion/30 bg-ion/10",
  live: "text-cyan border-cyan/30 bg-cyan/10",
};

const TONE_DOT: Record<Tone, string> = {
  ok: "bg-ok",
  warn: "bg-warn",
  danger: "bg-danger",
  muted: "bg-faint",
  info: "bg-ion",
  live: "bg-cyan",
};

export function Pill({ tone = "muted", children, live = false }: { tone?: Tone; children: ReactNode; live?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-[3px] font-mono text-[10px] font-semibold uppercase tracking-[0.14em] ${TONE_CLASS[tone]}`}
    >
      {live ? <i className={`dot-live size-[7px] rounded-full ${TONE_DOT[tone]}`} /> : <i className={`size-[6px] rounded-full ${TONE_DOT[tone]}`} />}
      {children}
    </span>
  );
}

/* ---------------------------------------------------------------- */
/* Buttons                                                           */
/* ---------------------------------------------------------------- */

const BTN_VARIANTS = {
  primary: "bg-ion-2 text-white hover:bg-ion border-transparent shadow-[0_1px_10px_rgba(110,91,255,0.35)]",
  ghost: "bg-white/[0.04] text-ink-2 hover:text-ink hover:bg-white/[0.08] border-line-2",
  danger: "bg-danger/15 text-danger hover:bg-danger/25 border-danger/40",
  "danger-ghost": "bg-transparent text-danger/80 hover:text-danger hover:bg-danger/10 border-danger/25",
  subtle: "bg-transparent text-mute hover:text-ink-2 border-transparent hover:bg-white/[0.04]",
};

export function Button({
  children,
  onClick,
  variant = "ghost",
  disabled,
  small,
  type = "button",
  className = "",
  title,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: keyof typeof BTN_VARIANTS;
  disabled?: boolean;
  small?: boolean;
  type?: "button" | "submit";
  className?: string;
  title?: string;
}) {
  return (
    <button
      type={type}
      title={title}
      onClick={onClick}
      disabled={disabled}
      className={`group relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-lg border font-medium transition-all duration-150 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40 ${
        small ? "px-2.5 py-1 text-[11.5px]" : "px-3.5 py-1.5 text-[13px]"
      } ${BTN_VARIANTS[variant]} ${className}`}
    >
      {variant === "primary" && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-full"
        />
      )}
      <span className="relative z-10 inline-flex items-center justify-center gap-2">{children}</span>
    </button>
  );
}

/* ---------------------------------------------------------------- */
/* Stat card                                                         */
/* ---------------------------------------------------------------- */

export function Stat({
  label,
  value,
  sub,
  icon,
  accent = "text-ion",
  format,
  spark,
  sparkColor = "#8b7cff",
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon?: ReactNode;
  accent?: string;
  format?: (value: number) => string;
  spark?: number[];
  sparkColor?: string;
}) {
  return (
    <SpotlightCard className="panel h-full overflow-hidden">
      <div className={`pointer-events-none absolute -right-8 -top-8 size-28 rounded-full bg-current opacity-[0.05] blur-2xl ${accent}`} />
      <CornerTicks />
      <div className="relative p-5">
        <div className="flex items-start justify-between">
          <span className="micro-label">{label}</span>
          {icon && <span className={`opacity-70 ${accent}`}>{icon}</span>}
        </div>
        <div className="mt-3 flex items-end justify-between gap-3">
          <div className="font-mono text-[30px] leading-none font-semibold tracking-tight tabular-nums">
            {typeof value === "number" ? <AnimatedNumber value={value} format={format} /> : value}
          </div>
          {spark && spark.length > 1 && (
            <Sparkline data={spark} color={sparkColor} height={28} className="w-[104px] shrink-0 opacity-80" />
          )}
        </div>
        {sub && <div className="mt-2 text-xs text-mute">{sub}</div>}
      </div>
    </SpotlightCard>
  );
}


/* ---------------------------------------------------------------- */
/* Segmented control                                                 */
/* ---------------------------------------------------------------- */

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  size = "md",
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  size?: "sm" | "md";
}) {
  return (
    <div className={`inline-flex items-center gap-1 rounded-lg border border-line bg-panel-2/60 p-1`}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          className={`relative rounded-md font-medium transition-colors ${size === "sm" ? "px-2.5 py-1 text-[11px]" : "px-3 py-1.5 text-xs"} ${
            value === option.value ? "text-white" : "text-mute hover:text-ink-2"
          }`}
        >
          {value === option.value && (
            <motion.span
              layoutId={`seg-${options.map((o) => o.value).join("-")}`}
              className="absolute inset-0 rounded-md bg-ion-2/90"
              transition={{ type: "spring", bounce: 0.25, duration: 0.4 }}
            />
          )}
          <span className="relative z-10">{option.label}</span>
        </button>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* Toggle                                                            */
/* ---------------------------------------------------------------- */

export function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: (value: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors disabled:opacity-40 ${
        checked ? "border-ion-2/60 bg-ion-2/80" : "border-line-2 bg-white/[0.05]"
      }`}
    >
      <motion.span
        layout
        transition={{ type: "spring", bounce: 0.3, duration: 0.3 }}
        className={`absolute top-1/2 size-[18px] -translate-y-1/2 rounded-full ${checked ? "right-1 bg-white" : "left-1 bg-mute"}`}
      />
    </button>
  );
}

/* ---------------------------------------------------------------- */
/* Modal + Confirm                                                   */
/* ---------------------------------------------------------------- */

export function Modal({
  open,
  onClose,
  title,
  children,
  width = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  width?: string;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useOverlay("confirm", open);
  useFocusTrap(dialogRef, open, "confirm");

  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape" && isTopOverlay("confirm")) onClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={typeof title === "string" ? title : "Dialog"}
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 4 }}
            transition={{ type: "spring", bounce: 0.2, duration: 0.35 }}
            onClick={(event) => event.stopPropagation()}
            className={`panel w-full ${width} shadow-2xl shadow-black/60`}
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <div className="text-sm font-semibold">{title}</div>
              <button type="button" onClick={onClose} className="rounded p-1 text-mute transition-colors hover:bg-white/5 hover:text-ink" aria-label="Close">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m5 5 14 14M19 5 5 19" /></svg>
              </button>
            </div>
            <div className="max-h-[70vh] overflow-y-auto p-5">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export interface ConfirmSpec {
  title: string;
  body: string;
  actionLabel: string;
  danger?: boolean;
  run: () => void | Promise<void>;
}

export function useConfirm() {
  const queryClient = useQueryClient();
  return queryClient;
}

/* ---------------------------------------------------------------- */
/* Empty state                                                       */
/* ---------------------------------------------------------------- */

export function Empty({ icon, title, text }: { icon?: ReactNode; title: string; text?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      {icon && <div className="mb-1 text-faint">{icon}</div>}
      <div className="text-sm font-medium text-ink-2">{title}</div>
      {text && <div className="max-w-sm text-xs text-mute">{text}</div>}
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* Toasts                                                            */
/* ---------------------------------------------------------------- */

export interface ToastItem {
  id: number;
  message: string;
  tone: Tone;
}

export function ToastStack({ toasts }: { toasts: ToastItem[] }) {
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed bottom-5 right-5 z-[60] flex flex-col items-end gap-2">
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ type: "spring", bounce: 0.25, duration: 0.35 }}
            className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-line-2 bg-panel-2/95 px-4 py-2.5 text-[13px] shadow-xl shadow-black/50 backdrop-blur"
          >
            <i className={`size-2 rounded-full ${TONE_DOT[toast.tone]}`} />
            {toast.message}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
