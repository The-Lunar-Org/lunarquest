import type { AccentFinish } from "./accent";

export const PLATFORM_OS_VALUES = ["macos", "windows", "linux"] as const;
export type PlatformOS = (typeof PLATFORM_OS_VALUES)[number];

export type OSProfile = "auto" | PlatformOS;
export type ThemePreference = "system" | "dark" | "light";
export type ResolvedTheme = "dark" | "light";
export type Density = "comfortable" | "compact";
export type WindowFramePreference = "auto" | "native" | "integrated";
export type ChromeMode = "native" | "custom" | "web";

/** "auto" follows the operating system media query; "on" forces it; "off" disables it. */
export type MotionPreference = "auto" | "on" | "off";
export type ContrastPreference = "auto" | "on" | "off";
export type TextScalePreference = "default" | "large" | "xlarge";
export type AppLayout = "classic" | "orbit";

export type SessionType = "wayland" | "x11" | null;

export interface PlatformEnvironment {
  os: PlatformOS;
  arch: string;
  desktopEnvironment: string | null;
  sessionType: SessionType;
  isTilingWm: boolean;
  tilingWm: string | null;
}

export interface AppearancePreferences {
  theme: ThemePreference;
  density: Density;
  osProfile: OSProfile;
  windowFrame: WindowFramePreference;
  /** Classic shell (default) or the beta Orbit shell. */
  layout: AppLayout;
  useSystemAccent: boolean;
  /** Custom accent hex; null means "follow the system accent". */
  accentColor: string | null;
  /** Gradient treatment applied to primary actions and glows. */
  accentFinish: AccentFinish;
  reducedMotion: MotionPreference;
  highContrast: ContrastPreference;
  textScale: TextScalePreference;
}

export interface PlatformContextValue {
  isTauri: boolean;
  runtime: "tauri" | "web";
  actualOs: PlatformOS;
  os: PlatformOS;
  arch: string;
  desktopEnvironment: string | null;
  sessionType: SessionType;
  isTilingWm: boolean;
  tilingWm: string | null;
  themePreference: ThemePreference;
  theme: ResolvedTheme;
  density: Density;
  osProfile: OSProfile;
  windowFrame: WindowFramePreference;
  /** Classic shell (default) or the beta Orbit shell. */
  layout: AppLayout;
  useSystemAccent: boolean;
  /** The resolved accent currently painted across the interface. */
  accentColor: string;
  /** The user's custom accent, or null when following the system accent. */
  customAccent: string | null;
  accentFinish: AccentFinish;
  /** Normalised system accent, shown in the "System" swatch. */
  systemAccentColor: string;
  /** Raw OS media-query detection, surfaced as a read-only status. */
  prefersReducedMotion: boolean;
  prefersHighContrast: boolean;
  /** Preference as chosen in Settings (Auto / On / Off). */
  reducedMotionPreference: MotionPreference;
  highContrastPreference: ContrastPreference;
  textScale: TextScalePreference;
  /** Effective state after applying the user override, used by CSS and components. */
  reducedMotionActive: boolean;
  highContrastActive: boolean;
  chromeMode: ChromeMode;
  isPreviewProfile: boolean;
  setTheme: (theme: ThemePreference) => void;
  setDensity: (density: Density) => void;
  setOsProfile: (profile: OSProfile) => void;
  setWindowFrame: (frame: WindowFramePreference) => void;
  setLayout: (layout: AppLayout) => void;
  setUseSystemAccent: (enabled: boolean) => void;
  setAccentColor: (hex: string | null) => void;
  setAccentFinish: (finish: AccentFinish) => void;
  setReducedMotion: (preference: MotionPreference) => void;
  setHighContrast: (preference: ContrastPreference) => void;
  setTextScale: (preference: TextScalePreference) => void;
  resetAppearance: () => void;
}
