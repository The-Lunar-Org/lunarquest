export const PLATFORM_OS_VALUES = ["macos", "windows", "linux"] as const;
export type PlatformOS = (typeof PLATFORM_OS_VALUES)[number];

export type OSProfile = "auto" | PlatformOS;
export type ThemePreference = "system" | "dark" | "light";
export type ResolvedTheme = "dark" | "light";
export type Density = "comfortable" | "compact";
export type WindowFramePreference = "auto" | "native" | "integrated";
export type ChromeMode = "native" | "custom" | "web";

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
  useSystemAccent: boolean;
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
  useSystemAccent: boolean;
  prefersReducedMotion: boolean;
  prefersHighContrast: boolean;
  accentColor: string;
  chromeMode: ChromeMode;
  isPreviewProfile: boolean;
  setTheme: (theme: ThemePreference) => void;
  setDensity: (density: Density) => void;
  setOsProfile: (profile: OSProfile) => void;
  setWindowFrame: (frame: WindowFramePreference) => void;
  setUseSystemAccent: (enabled: boolean) => void;
  resetAppearance: () => void;
}
