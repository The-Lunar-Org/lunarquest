import { useEffect, type RefObject } from "react";
import { isTopOverlay } from "@/components/overlay";

const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  "textarea:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

function focusableWithin(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (element) => !element.hasAttribute("hidden") && element.getAttribute("aria-hidden") !== "true"
  );
}

/**
 * Dialog focus management: move focus in on open, keep Tab inside, and restore the
 * previously focused element on close. Used by the confirm modal, command palette,
 * and the mobile navigation drawer.
 */
export function useFocusTrap(ref: RefObject<HTMLElement | null>, active: boolean, id: string) {
  useEffect(() => {
    if (!active) return;
    const container = ref.current;
    if (!container) return;

    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const focusInitial = () => {
      const preferred = container.querySelector<HTMLElement>("[data-autofocus]");
      const target = preferred ?? focusableWithin(container)[0] ?? container;
      if (target === container) container.tabIndex = -1;
      target.focus({ preventScroll: true });
    };

    // Focus synchronously: the dialog contents are committed before effects run.
    focusInitial();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !isTopOverlay(id)) return;
      const items = focusableWithin(container);
      event.preventDefault();
      if (items.length === 0) {
        container.focus({ preventScroll: true });
        return;
      }
      const current = document.activeElement as HTMLElement | null;
      const index = current ? items.indexOf(current) : -1;
      // Drive focus manually: Safari/WebKit's native Tab order can otherwise drop
      // focus to the document even when every background node is inert.
      const next = event.shiftKey
        ? items[index <= 0 ? items.length - 1 : index - 1]
        : items[index === -1 || index === items.length - 1 ? 0 : index + 1];
      next.focus({ preventScroll: true });
    };

    document.addEventListener("keydown", onKeyDown, true);

    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      // Defer so the overlay stack has released inert/scroll-lock first.
      queueMicrotask(() => {
        if (previous && document.contains(previous)) {
          previous.focus({ preventScroll: true });
        }
      });
    };
  }, [ref, active, id]);
}
