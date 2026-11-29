import { useEffect } from "react";
import { popOverlay, pushOverlay } from "@/components/overlay";

/**
 * Registers a dialog with the overlay stack. While any dialog is active the app
 * shell is inert, aria-hidden, and the page scroll is locked.
 */
export function useOverlay(id: string, active: boolean) {
  useEffect(() => {
    if (!active) return;
    pushOverlay(id);
    return () => popOverlay(id);
  }, [id, active]);
}
