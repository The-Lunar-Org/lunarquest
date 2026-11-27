import type {
  AppearancePreferences,
  AppLayout,
  ContrastPreference,
  Density,
  MotionPreference,
  OSProfile,
  TextScalePreference,
  ThemePreference,
  WindowFramePreference,
} from "./types";
import {
  DEFAULT_ACCENT,
  DEFAULT_ACCENT_FINISH,
  isAccentFinish,
  normalizeAccentHex,
} from "./accent";
import { PLATFORM_OS_VALUES } from "./types";

export const APPEARANCE_STORAGE_KEY = "lunarquest_appearance_v1";
export const LAST_VIEW_STORAGE_KEY = "lunarquest_last_view_v1";

export const DEFAULT_APPEARANCE: AppearancePreferences = {
  theme: "system",
  density: "comfortable",
  osProfile: "auto",
  windowFrame: "auto",
  layout: "classic",
  useSystemAccent: false,
  accentColor: DEFAULT_ACCENT,
  accentFinish: DEFAULT_ACCENT_FINISH,
  reducedMotion: "auto",
  highContrast: "auto",
  textScale: "default",
};

const THEME_VALUES: ThemePreference[] = ["system", "dark", "light"];
const DENSITY_VALUES: Density[] = ["comfortable", "compact"];
const OS_PROFILE_VALUES: OSProfile[] = ["auto", ...PLATFORM_OS_VALUES];
const WINDOW_FRAME_VALUES: WindowFramePreference[] = ["auto", "native", "integrated"];
const LAYOUT_VALUES: AppLayout[] = ["classic", "orbit"];
const MOTION_VALUES: MotionPreference[] = ["auto", "on", "off"];
const CONTRAST_VALUES: ContrastPreference[] = ["auto", "on", "off"];
const TEXT_SCALE_VALUES: TextScalePreference[] = ["default", "large", "xlarge"];

function isOneOf<T extends string>(value: unknown, values: readonly T[]): value is T {
  return typeof value === "string" && values.includes(value as T);
}

export function loadAppearance(): AppearancePreferences {
  try {
    const raw = localStorage.getItem(APPEARANCE_STORAGE_KEY);
    if (!raw) return DEFAULT_APPEARANCE;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return DEFAULT_APPEARANCE;
    const candidate = parsed as Record<string, unknown>;
    return {
      theme: isOneOf(candidate.theme, THEME_VALUES) ? candidate.theme : DEFAULT_APPEARANCE.theme,
      density: isOneOf(candidate.density, DENSITY_VALUES) ? candidate.density : DEFAULT_APPEARANCE.density,
      osProfile: isOneOf(candidate.osProfile, OS_PROFILE_VALUES)
        ? candidate.osProfile
        : DEFAULT_APPEARANCE.osProfile,
      windowFrame: isOneOf(candidate.windowFrame, WINDOW_FRAME_VALUES)
        ? candidate.windowFrame
        : DEFAULT_APPEARANCE.windowFrame,
      layout: isOneOf(candidate.layout, LAYOUT_VALUES)
        ? candidate.layout
        : DEFAULT_APPEARANCE.layout,
      useSystemAccent:
        typeof candidate.useSystemAccent === "boolean"
          ? candidate.useSystemAccent
          : DEFAULT_APPEARANCE.useSystemAccent,
      accentColor:
        typeof candidate.accentColor === "string"
          ? normalizeAccentHex(candidate.accentColor)
          : null,
      accentFinish: isAccentFinish(candidate.accentFinish)
        ? candidate.accentFinish
        : DEFAULT_APPEARANCE.accentFinish,
      reducedMotion: isOneOf(candidate.reducedMotion, MOTION_VALUES)
        ? candidate.reducedMotion
        : DEFAULT_APPEARANCE.reducedMotion,
      highContrast: isOneOf(candidate.highContrast, CONTRAST_VALUES)
        ? candidate.highContrast
        : DEFAULT_APPEARANCE.highContrast,
      textScale: isOneOf(candidate.textScale, TEXT_SCALE_VALUES)
        ? candidate.textScale
        : DEFAULT_APPEARANCE.textScale,
    };
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

export function saveAppearance(preferences: AppearancePreferences): void {
  try {
    localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // Storage may be disabled; the in-memory preference still applies for this session.
  }
}
