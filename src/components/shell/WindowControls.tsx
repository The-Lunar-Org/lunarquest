import React from "react";
import {
  closeWindow,
  minimizeWindow,
  toggleMaximizeWindow,
  useWindowMaximized,
} from "../../platform/nativeWindow";
import { cn } from "../../lib/cn";

interface WindowControlsProps {
  variant: "windows" | "macos" | "linux";
  className?: string;
}

const MinimizeGlyph = () => (
  <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
    <path d="M1 5h8" stroke="currentColor" strokeWidth="1" />
  </svg>
);

const MaximizeGlyph = ({ restored }: { restored: boolean }) =>
  restored ? (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
      <path d="M3.2 1.2h5.6v5.6M1.2 3.2h5.6v5.6H1.2V3.2Z" stroke="currentColor" strokeWidth="1" />
    </svg>
  ) : (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
      <path d="M1.5 1.5h7v7h-7v-7Z" stroke="currentColor" strokeWidth="1" />
    </svg>
  );

const CloseGlyph = () => (
  <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
    <path d="m1.5 1.5 7 7m0-7-7 7" stroke="currentColor" strokeWidth="1" />
  </svg>
);

export const WindowControls: React.FC<WindowControlsProps> = ({ variant, className }) => {
  const maximized = useWindowMaximized();

  if (variant === "macos") {
    return (
      <div className={cn("flex items-center gap-2", className)} data-no-drag>
        <button
          type="button"
          aria-label="Close window"
          onClick={() => void closeWindow()}
          className="h-3 w-3 rounded-full border border-black/20 bg-[#ff5f57] transition-opacity hover:opacity-80"
        />
        <button
          type="button"
          aria-label="Minimize window"
          onClick={() => void minimizeWindow()}
          className="h-3 w-3 rounded-full border border-black/20 bg-[#febc2e] transition-opacity hover:opacity-80"
        />
        <button
          type="button"
          aria-label={maximized ? "Restore window" : "Zoom window"}
          onClick={() => void toggleMaximizeWindow()}
          className="h-3 w-3 rounded-full border border-black/20 bg-[#28c840] transition-opacity hover:opacity-80"
        />
      </div>
    );
  }

  return (
    <div className={cn("flex h-full items-stretch", className)} data-no-drag>
      <button
        type="button"
        aria-label="Minimize window"
        className="caption-button"
        onClick={() => void minimizeWindow()}
      >
        <MinimizeGlyph />
      </button>
      <button
        type="button"
        aria-label={maximized ? "Restore window" : "Maximize window"}
        className="caption-button"
        onClick={() => void toggleMaximizeWindow()}
      >
        <MaximizeGlyph restored={maximized} />
      </button>
      <button
        type="button"
        aria-label="Close window"
        className="caption-button caption-close"
        onClick={() => void closeWindow()}
      >
        <CloseGlyph />
      </button>
    </div>
  );
};
