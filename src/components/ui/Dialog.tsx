import React, { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "../../lib/cn";
import { IconButton } from "./IconButton";

type DialogSize = "sm" | "md" | "lg" | "xl";

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: DialogSize;
  dismissible?: boolean;
  className?: string;
  bodyClassName?: string;
  bodyMask?: boolean;
}

const WIDTHS: Record<DialogSize, string> = {
  sm: "420px",
  md: "560px",
  lg: "760px",
  xl: "960px",
};

export const Dialog: React.FC<DialogProps> = ({
  open,
  onOpenChange,
  title,
  description,
  icon,
  children,
  footer,
  size = "md",
  dismissible = true,
  className,
  bodyClassName,
  bodyMask = true,
}) => {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [closing, setClosing] = useState(false);
  const wasOpenRef = useRef(false);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  if (open) wasOpenRef.current = true;

  const restoreFocus = () => {
    const target = restoreFocusRef.current;
    restoreFocusRef.current = null;
    if (target && target.isConnected) {
      window.requestAnimationFrame(() => target.focus({ preventScroll: true }));
    }
  };

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open) {
      setClosing(false);
      if (!dialog.open) {
        const active = document.activeElement;
        if (active instanceof HTMLElement && !dialog.contains(active)) {
          restoreFocusRef.current = active;
        }
        dialog.showModal();
        dialog.setAttribute("role", "dialog");
        dialog.setAttribute("aria-modal", "true");
        const preferred = dialog.querySelector<HTMLElement>("[data-autofocus]");
        if (preferred) {
          preferred.focus({ preventScroll: true });
        } else {
          const active = document.activeElement;
          const keepFieldFocus =
            active instanceof HTMLElement &&
            dialog.contains(active) &&
            active.matches("input, textarea, select, [contenteditable='true']");
          if (!keepFieldFocus) {
            dialog.focus({ preventScroll: true });
          }
        }
      }
      return;
    }

    if (dialog.open) {
      setClosing(true);
      const timer = window.setTimeout(() => {
        if (dialog.open) dialog.close();
        wasOpenRef.current = false;
        setClosing(false);
        restoreFocus();
      }, 150);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  useEffect(
    () => () => {
      if (ref.current?.open) ref.current.close();
    },
    []
  );

  if (!open && !closing && !wasOpenRef.current) return null;

  return createPortal(
    <dialog
      ref={ref}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      className={cn("ui-dialog", closing && "is-closing", className)}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      style={{ width: WIDTHS[size], maxWidth: "calc(100vw - 32px)" }}
      onCancel={(event) => {
        event.preventDefault();
        if (dismissible) onOpenChange(false);
      }}
      onMouseDown={(event) => {
        if (dismissible && event.target === event.currentTarget) onOpenChange(false);
      }}
    >
      <div className="flex max-h-[inherit] min-h-0 flex-col">
        <header className="flex items-start justify-between gap-5 border-b border-[var(--border-subtle)] px-6 py-4">
          <div className="flex min-w-0 items-start gap-3">
            {icon && (
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-secondary)]">
                {icon}
              </div>
            )}
            <div className="min-w-0">
              <h2 id={titleId} className="text-[14px] font-semibold tracking-tight text-[var(--text-primary)]">
                {title}
              </h2>
              {description && (
                <p id={descriptionId} className="mt-0.5 text-[11px] leading-5 text-[var(--text-tertiary)]">
                  {description}
                </p>
              )}
            </div>
          </div>
          {dismissible && (
            <IconButton label="Close dialog" onClick={() => onOpenChange(false)} className="-mr-1 -mt-1">
              <X className="h-4 w-4" />
            </IconButton>
          )}
        </header>

        <div
          className={cn(
            "min-h-0 flex-1 overflow-y-auto px-6 py-5",
            bodyMask && "modal-scroll-mask",
            bodyClassName
          )}
        >
          {children}
        </div>

        {footer && (
          <footer className="border-t border-[var(--border-subtle)] bg-[color-mix(in_srgb,var(--surface-canvas)_70%,var(--surface-raised))] px-6 py-3">
            {footer}
          </footer>
        )}
      </div>
    </dialog>,
    document.body
  );
};

interface DialogActionsProps {
  secondary?: React.ReactNode;
  primary?: React.ReactNode;
  leading?: React.ReactNode;
}

export const DialogActions: React.FC<DialogActionsProps> = ({ secondary, primary, leading }) => (
  <div className="flex items-center justify-between gap-4">
    <div className="min-w-0">{leading}</div>
    <div className="dialog-actions">
      {secondary}
      {primary}
    </div>
  </div>
);
