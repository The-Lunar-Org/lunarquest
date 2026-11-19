import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

interface DrawerProps { open: boolean; onClose: () => void; title: string; eyebrow: string; children: React.ReactNode; side?: "right" | "left"; className?: string; }

export const Drawer: React.FC<DrawerProps> = ({ open, onClose, title, eyebrow, children, side = "right", className = "" }) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); onClose(); return; }
      if (event.key !== "Tab") return;
      const focusable = panelRef.current?.querySelectorAll<HTMLElement>('button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])');
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => { document.body.style.overflow = previousOverflow; document.removeEventListener("keydown", onKeyDown); returnFocus.current?.focus(); };
  }, [onClose, open]);

  if (!open) return null;
  return createPortal(
    <div className="lq-overlay-root" data-side={side}>
      <button type="button" className="lq-overlay-backdrop" aria-label="Close panel" onClick={onClose} />
      <div ref={panelRef} className={`lq-drawer ${className}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="lq-drawer-head"><div><span className="lq-drawer-eyebrow">{eyebrow}</span><h2>{title}</h2></div><button ref={closeRef} type="button" className="lq-drawer-close" onClick={onClose} aria-label="Close panel"><X size={17} strokeWidth={1.5} /></button></div>
        <div className="lq-drawer-body">{children}</div>
      </div>
    </div>,
    document.body
  );
};
