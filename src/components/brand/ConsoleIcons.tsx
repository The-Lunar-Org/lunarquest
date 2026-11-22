import React from "react";

/**
 * Original geometric platform and presence glyphs.
 *
 * These marks are drawn from basic shapes only. They do not reproduce any third-party
 * logo, wordmark, or console badge, and every icon inherits currentColor at the caller's size.
 */

export const MacOsIcon: React.FC<{ className?: string }> = ({ className = "h-4 w-4" }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="3" y="4" width="18" height="12" rx="2" stroke="currentColor" strokeWidth="1.5" />
    <path d="M8 20h8M12 16v4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M7 8h6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const WindowsOsIcon: React.FC<{ className?: string }> = ({ className = "h-4 w-4" }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" strokeWidth="1.5" />
    <path d="M12 5v14" stroke="currentColor" strokeWidth="1.5" />
    <path d="M3 12h18" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.55" />
  </svg>
);

export const LinuxOsIcon: React.FC<{ className?: string }> = ({ className = "h-4 w-4" }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" stroke="currentColor" strokeWidth="1.5" />
    <path
      d="M8 9.5l3.5 3-3.5 3"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M13.5 15.5H16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const ChatPresenceIcon: React.FC<{ className?: string }> = ({ className = "h-4 w-4" }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M4 5.5h16v10H9l-4 3v-3H4v-10Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <circle cx="8.5" cy="10.5" r="1" fill="currentColor" />
    <circle cx="12" cy="10.5" r="1" fill="currentColor" />
    <circle cx="15.5" cy="10.5" r="1" fill="currentColor" />
  </svg>
);

export const ConsoleIcon: React.FC<{ className?: string }> = ({ className = "h-4 w-4" }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M7 7.5h10a4 4 0 0 1 3.9 4.9l-.7 3.4a2.4 2.4 0 0 1-4.2 1l-1.1-1.3H9.1L8 16.8a2.4 2.4 0 0 1-4.2-1l-.7-3.4A4 4 0 0 1 7 7.5Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path d="M8 11v3M6.5 12.5h3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    <circle cx="15.4" cy="11.4" r="1" fill="currentColor" />
    <circle cx="17.6" cy="13.2" r="1" fill="currentColor" />
  </svg>
);

export const HandheldIcon: React.FC<{ className?: string }> = ({ className = "h-4 w-4" }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="5" y="5" width="14" height="14" rx="4" stroke="currentColor" strokeWidth="1.5" />
    <path d="M8 9.5h3M9.5 8v3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    <circle cx="15.5" cy="10" r="1" fill="currentColor" />
    <circle cx="15.5" cy="14" r="1" fill="currentColor" />
  </svg>
);

export const ArenaIcon: React.FC<{ className?: string }> = ({ className = "h-4 w-4" }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M4 5h16l-8 14L4 5Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path d="M9 9h6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const PlayStationIcon = HandheldIcon;
export const XboxIcon = ConsoleIcon;
export const ValorantIcon = ArenaIcon;
export const DiscordIcon = ChatPresenceIcon;
export const AppleIcon = MacOsIcon;
export const WindowsIcon = WindowsOsIcon;
export const LinuxIcon = LinuxOsIcon;


/**
 * Live signal node: a pulsing radio node used in topology and interceptor
 * diagrams. Pair with the `sig-node` CSS animation class.
 */
export const SignalNode: React.FC<{
  className?: string;
  active?: boolean;
}> = ({ className = "h-2 w-2", active = false }) => (
  <svg viewBox="0 0 8 8" className={active ? `${className} sig-node` : className} aria-hidden="true">
    <circle cx="4" cy="4" r="2.4" fill="currentColor" />
    <circle cx="4" cy="4" r="3.6" fill="none" stroke="currentColor" strokeOpacity="0.45" strokeWidth="0.8" />
  </svg>
);
