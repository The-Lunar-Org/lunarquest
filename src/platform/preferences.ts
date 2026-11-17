import type {
  AppearancePreferences,
  Density,
  OSProfile,
  ThemePreference,
  WindowFramePreference,
} from "./types";
import { PLATFORM_OS_VALUES } from "./types";

export const APPEARANCE_STORAGE_KEY = "lunarquest_appearance_v1";
export const LAST_VIEW_STORAGE_KEY = "lunarquest_last_view_v1";

export const DEFAULT_APPEARANCE: AppearancePreferences = {
  theme: "system",
  density: "comfortable",
  osProfile: "auto",
  windowFrame: "auto",
  useSystemAccent: true,
};

const THEME_VALUES: ThemePreference[] = ["system", "dark", "light"];
const DENSITY_VALUES: Density[] = ["comfortable", "compact"];
const OS_PROFILE_VALUES: OSProfile[] = ["auto", ...PLATFORM_OS_VALUES];
const WINDOW_FRAME_VALUES: WindowFramePreference[] = ["auto", "native", "integrated"];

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
      useSystemAccent:
        typeof candidate.useSystemAccent === "boolean"
          ? candidate.useSystemAccent
          : DEFAULT_APPEARANCE.useSystemAccent,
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
