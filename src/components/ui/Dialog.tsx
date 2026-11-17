import React, { useEffect, useId, useRef } from "react";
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
}) => {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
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
    if (!open && dialog.open) {
      dialog.close();
    }
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <dialog
      ref={ref}
      tabIndex={-1}
      className={cn("ui-dialog", className)}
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
        <header className="flex items-start justify-between gap-5 border-b border-[var(--border-subtle)] px-5 py-4">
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

        <div className={cn("min-h-0 flex-1 overflow-y-auto px-5 py-4", bodyClassName)}>{children}</div>

        {footer && (
          <footer className="border-t border-[var(--border-subtle)] bg-[color-mix(in_srgb,var(--surface-canvas)_70%,var(--surface-raised))] px-5 py-3">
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
