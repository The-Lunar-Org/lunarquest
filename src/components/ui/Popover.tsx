import React, { useEffect, use, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface PopoverProps {
  /** The trigger element the popover anchors to. Recomputed on scroll and resize. */
  anchor: HTMLElement | null;
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  /** Minimum width defaults to the anchor width. */
  minWidth?: number;
  maxWidth?: number;
  className?: string;
  ariaLabel?: string;
  align?: "start" | "end" | "center";
  /** Preferred side; flips automatically when the viewport cannot fit it. */
  side?: "bottom" | "top";
  closeOnEscape?: boolean;
}

interface PopoverPosition {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  side: "top" | "bottom";
}

/**
 * Portal-rendered popover: renders into document.body at z-index 100 so it can
 * never be clipped by card borders or scroll containers. Collision-aware: it
 * flips above the anchor when the viewport lacks space below, clamps to the
 * window edges, and follows its anchor on scroll and resize.
 */
export const Popover: React.FC<PopoverProps> = ({
  anchor,
  open,
  onClose,
  children,
  minWidth,
  maxWidth = 420,
  className = "",
  ariaLabel,
  align = "start",
  side = "bottom",
  closeOnEscape = true,
}) => {
  const popoverRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<PopoverPosition | null>(null);

  const measure = React.useCallback(() => {
    const popover = popoverRef.current;
    if (!anchor || !popover) return;
    const rect = anchor.getBoundingClientRect();
    const margin = 6;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    const width = Math.min(
      maxWidth,
      Math.max(minWidth ?? rect.width, Math.min(rect.width, 380))
    );

    let left: number;
    if (align === "end") {
      left = rect.right - width;
    } else if (align === "center") {
      left = rect.left + rect.width / 2 - width / 2;
    } else {
      left = rect.left;
    }
    left = Math.max(8, Math.min(left, viewportWidth - width - 8));

    // Flip when the preferred side cannot fit at least 180px of the popover.
    const spaceBelow = viewportHeight - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    let resolvedSide: "top" | "bottom" = side;
    if (side === "bottom" && spaceBelow < 180 && spaceAbove > spaceBelow) {
      resolvedSide = "top";
    } else if (side === "top" && spaceAbove < 180 && spaceBelow > spaceAbove) {
      resolvedSide = "bottom";
    }

    const available =
      (resolvedSide === "bottom" ? spaceBelow : spaceAbove) - 8;

    setPosition({
      left,
      width,
      maxHeight: Math.max(180, Math.min(available, 420)),
      top:
        resolvedSide === "bottom"
          ? rect.bottom + margin
          : Math.max(8, rect.top - margin),
      side: resolvedSide,
    });
  }, [align, anchor, maxWidth, minWidth, side]);

  useLayoutEffect(() => {
    if (!open || !anchor) {
      setPosition(null);
      return;
    }
    // First pass: render hidden at 0,0 to size the content, then measure.
    const frame = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(frame);
  }, [anchor, measure, open]);

  useEffect(() => {
    if (!open || !anchor) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (popoverRef.current?.contains(target) || anchor.contains(target)) return;
      onClose();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (closeOnEscape && event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    const handleScroll = () => measure();
    const handleResize = () => measure();

    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", handleResize);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleResize);
    };
  }, [anchor, closeOnEscape, measure, onClose, open]);

  if (!open || !anchor) return null;

  return createPortal(
    <div
      ref={popoverRef}
      role="dialog"
      aria-label={ariaLabel}
      data-side={position?.side ?? side}
      className={`portal-popover bg-[#0E0E11] ${className}`}
      style={
        position
          ? {
              top: position.top,
              left: position.left,
              width: position.width,
              maxHeight: position.maxHeight,
              zIndex: 9999,
              backgroundColor: "#0E0E11",
            }
          : { top: -9999, left: -9999, visibility: "hidden", zIndex: 9999, backgroundColor: "#0E0E11" }
      }
    >
      {children}
    </div>,
    document.body
  );
};
