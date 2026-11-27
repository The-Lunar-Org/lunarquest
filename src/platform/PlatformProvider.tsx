import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { fallbackEnvironment,getPlatformEnvironment, isTauriRuntime } from "./detect";
import {
  DEFAULT_ACCENT,
  normalizeAccentHex,
  resolveAccentPalette,
  type AccentFinish,
} from "./accent";
import {
  applyNativeChrome,
  applyNativeEffects,
  applyNativeTheme,
  resolveChromeMode,
  subscribeToNativeTheme,
} from "./nativeWindow";
import {
  DEFAULT_APPEARANCE,
  loadAppearance,
  saveAppearance,
} from "./preferences";
import type {
  AppearancePreferences,
  AppLayout,
  ContrastPreference,
  Density,
  MotionPreference,
  OSProfile,
  PlatformContextValue,
  PlatformEnvironment,
  ResolvedTheme,
  TextScalePreference,
  ThemePreference,
  WindowFramePreference,
} from "./types";

const FALLBACK_ACCENT = "#8E8E93";

const PlatformContext = createContext<PlatformContextValue | null>(null);

function useMediaQuery(query: string, initial = false): boolean {
  const [matches, setMatches] = useState(() => {
    if (typeof window === "undefined" || !window.matchMedia) return initial;
    return window.matchMedia(query).matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const media = window.matchMedia(query);
    setMatches(media.matches);
    const handleChange = (event: MediaQueryListEvent) => setMatches(event.matches);
    media.addEventListener("change", handleChange);
    return () => media.removeEventListener("change", handleChange);
  }, [query]);

  return matches;
}

function readSystemAccent(enabled: boolean): string {
  if (!enabled || typeof document === "undefined") return FALLBACK_ACCENT;
  if (typeof CSS === "undefined" || !CSS.supports("color", "AccentColor")) return FALLBACK_ACCENT;
  try {
    const probe = document.createElement("span");
    probe.style.color = "AccentColor";
    probe.style.display = "none";
    document.body.appendChild(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    if (value && value !== "AccentColor" && value !== "rgba(0, 0, 0, 0)") return value;
  } catch {
    // AccentColor is not supported by this webview.
  }
  return FALLBACK_ACCENT;
}

export const PlatformProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const tauri = isTauriRuntime();
  const [environment, setEnvironment] = useState<PlatformEnvironment>(() => fallbackEnvironment());
  const [preferences, setPreferences] = useState<AppearancePreferences>(() => loadAppearance());
  const systemDark = useMediaQuery("(prefers-color-scheme: dark)", true);
  const prefersReducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const prefersHighContrast = useMediaQuery("(prefers-contrast: more)");
  const [nativeTheme, setNativeTheme] = useState<ResolvedTheme | null>(null);
  const [systemAccentColor, setSystemAccentColor] = useState(FALLBACK_ACCENT);
  const [materialActive, setMaterialActive] = useState(false);
  const appliedChromeMode = useRef<string | null>(null);

  useEffect(() => {
    let disposed = false;
    getPlatformEnvironment().then((next) => {
      if (!disposed) setEnvironment(next);
    });
    return () => {
      disposed = true;
    };
  }, []);

  useEffect(() => {
    return subscribeToNativeTheme((theme) => setNativeTheme(theme));
  }, []);

  const actualOs = environment.os;
  const os = preferences.osProfile === "auto" ? actualOs : preferences.osProfile;
  const theme: ResolvedTheme =
    preferences.theme === "system"
      ? nativeTheme ?? (systemDark ? "dark" : "light")
      : preferences.theme;
  const isPreviewProfile = preferences.osProfile !== "auto" && preferences.osProfile !== actualOs;
  const reducedMotionActive =
    preferences.reducedMotion === "on" ||
    (preferences.reducedMotion === "auto" && prefersReducedMotion);
  const highContrastActive =
    preferences.highContrast === "on" ||
    (preferences.highContrast === "auto" && prefersHighContrast);
  const chromeMode = useMemo(
    () =>
      resolveChromeMode({
        actualOs,
        profile: os,
        framePreference: preferences.windowFrame,
        isTilingWm: environment.isTilingWm,
      }),
    [actualOs, environment.isTilingWm, os, preferences.windowFrame]
  );

  const accentColor =
    preferences.accentColor ??
    (preferences.useSystemAccent ? systemAccentColor : DEFAULT_ACCENT);
  const accentPalette = useMemo(
    () => resolveAccentPalette(accentColor, preferences.accentFinish),
    [accentColor, preferences.accentFinish]
  );

  useEffect(() => {
    // Always read the OS accent so the "System" swatch can preview it, even when
    // a custom accent is active.
    setSystemAccentColor(normalizeAccentHex(readSystemAccent(true)) ?? FALLBACK_ACCENT);
  }, [theme, os]);

  useEffect(() => {
    saveAppearance(preferences);
  }, [preferences]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.os = os;
    root.dataset.actualOs = actualOs;
    root.dataset.theme = theme;
    root.dataset.density = preferences.density;
    root.dataset.layout = preferences.layout;
    root.dataset.chrome = chromeMode;
    root.dataset.contrast = highContrastActive ? "more" : "normal";
    root.dataset.reducedMotion = reducedMotionActive ? "reduce" : "no-preference";
    root.dataset.textScale = preferences.textScale;
    root.dataset.runtime = tauri ? "tauri" : "web";
    root.dataset.systemAccent = String(preferences.useSystemAccent);
    root.dataset.material = materialActive ? "native" : "fallback";
    root.style.colorScheme = theme;
  }, [
    actualOs,
    chromeMode,
    materialActive,
    os,
    preferences.density,
    preferences.layout,
    preferences.textScale,
    preferences.useSystemAccent,
    highContrastActive,
    reducedMotionActive,
    tauri,
    theme,
  ]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--accent", accentPalette.accent);
    root.style.setProperty("--accent-strong", accentPalette.strong);
    root.style.setProperty("--accent-text", accentPalette.text);
    root.style.setProperty("--accent-soft", accentPalette.soft);
    root.style.setProperty("--accent-line", accentPalette.line);
    root.style.setProperty("--accent-2", accentPalette.companion);
    root.style.setProperty("--accent-grad", accentPalette.gradient);
    root.style.setProperty("--glow", accentPalette.glow);
    root.style.setProperty("--glow-2", accentPalette.glowSoft);
    root.style.setProperty("--ambient-color", accentPalette.ambient);
    root.style.setProperty("--spotlight-color", accentPalette.spotlight);
  }, [accentPalette]);

  useLayoutEffect(() => {
    let disposed = false;
    void applyNativeTheme(preferences.theme, theme);
    if (appliedChromeMode.current !== chromeMode) {
      appliedChromeMode.current = chromeMode;
      void applyNativeChrome(actualOs, chromeMode);
    }
    const forceOpaque =
      highContrastActive || (actualOs === "windows" && preferences.theme !== "system");
    applyNativeEffects(actualOs, os, forceOpaque)
      .then((active) => {
        if (!disposed) setMaterialActive(active);
      })
      .catch(() => {
        if (!disposed) setMaterialActive(false);
      });
    return () => {
      disposed = true;
    };
  }, [actualOs, chromeMode, highContrastActive, os, preferences.theme, theme]);

  useEffect(() => {
    // Pointer input can fire at 120 Hz. Coalesce all spotlight work into one animation frame and
    // ignore sub-pixel movement so hover never forces a style/layout recalculation per event.
    let surface: HTMLElement | null = null;
    let frame = 0;
    let pending: { clientX: number; clientY: number } | null = null;
    let lastX = -1;
    let lastY = -1;

    const flush = () => {
      frame = 0;
      if (!surface || !pending) return;
      const rect = surface.getBoundingClientRect();
      surface.style.setProperty("--spot-x", `${pending.clientX - rect.left}px`);
      surface.style.setProperty("--spot-y", `${pending.clientY - rect.top}px`);
      surface.classList.add("is-spotlighting");
      pending = null;
    };

    const trackSpotlight = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const next = target.closest<HTMLElement>("[data-spotlight]");
      if (next !== surface) {
        surface?.classList.remove("is-spotlighting");
        surface = next;
        lastX = -1;
        lastY = -1;
      }
      if (!surface) return;
      if (Math.abs(event.clientX - lastX) < 2 && Math.abs(event.clientY - lastY) < 2) return;
      lastX = event.clientX;
      lastY = event.clientY;
      pending = { clientX: event.clientX, clientY: event.clientY };
      if (!frame) frame = window.requestAnimationFrame(flush);
    };

    const clearSpotlight = (event: PointerEvent) => {
      if (!surface) return;
      const related = event.relatedTarget;
      if (!(related instanceof Node) || !surface.contains(related)) {
        surface.classList.remove("is-spotlighting");
        surface = null;
        pending = null;
      }
    };

    document.addEventListener("pointermove", trackSpotlight, { passive: true });
    document.addEventListener("pointerout", clearSpotlight, { passive: true });
    return () => {
      document.removeEventListener("pointermove", trackSpotlight);
      document.removeEventListener("pointerout", clearSpotlight);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    // Pause every CSS animation while the window is hidden/minimized so idle CPU reaches zero.
    const root = document.documentElement;
    const update = () => {
      root.dataset.visibility = document.visibilityState;
    };
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  useEffect(() => {
    const suppressContextMenu = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest("input, textarea, select, [contenteditable='true'], .allow-native-context-menu")) {
        return;
      }
      event.preventDefault();
    };

    document.addEventListener("contextmenu", suppressContextMenu);
    return () => document.removeEventListener("contextmenu", suppressContextMenu);
  }, []);

  const setTheme = useCallback((nextTheme: ThemePreference) => {
    setPreferences((current) => ({ ...current, theme: nextTheme }));
  }, []);

  const setDensity = useCallback((nextDensity: Density) => {
    setPreferences((current) => ({ ...current, density: nextDensity }));
  }, []);

  const setOsProfile = useCallback((nextProfile: OSProfile) => {
    setPreferences((current) => ({ ...current, osProfile: nextProfile }));
  }, []);

  const setWindowFrame = useCallback((nextFrame: WindowFramePreference) => {
    setPreferences((current) => ({ ...current, windowFrame: nextFrame }));
  }, []);

  const setLayout = useCallback((nextLayout: AppLayout) => {
    setPreferences((current) => ({ ...current, layout: nextLayout }));
  }, []);

  const setUseSystemAccent = useCallback((enabled: boolean) => {
    setPreferences((current) => ({
      ...current,
      useSystemAccent: enabled,
      accentColor: enabled ? null : current.accentColor,
    }));
  }, []);

  const setAccentColor = useCallback((hex: string | null) => {
    const normalized = hex ? normalizeAccentHex(hex) : null;
    setPreferences((current) => ({
      ...current,
      accentColor: normalized,
      useSystemAccent: normalized === null,
    }));
  }, []);

  const setAccentFinish = useCallback((finish: AccentFinish) => {
    setPreferences((current) => ({ ...current, accentFinish: finish }));
  }, []);

  const setReducedMotion = useCallback((preference: MotionPreference) => {
    setPreferences((current) => ({ ...current, reducedMotion: preference }));
  }, []);

  const setHighContrast = useCallback((preference: ContrastPreference) => {
    setPreferences((current) => ({ ...current, highContrast: preference }));
  }, []);

  const setTextScale = useCallback((preference: TextScalePreference) => {
    setPreferences((current) => ({ ...current, textScale: preference }));
  }, []);

  const resetAppearance = useCallback(() => {
    setPreferences(DEFAULT_APPEARANCE);
  }, []);

  const value = useMemo<PlatformContextValue>(
    () => ({
      isTauri: tauri,
      runtime: tauri ? "tauri" : "web",
      actualOs,
      os,
      arch: environment.arch,
      desktopEnvironment: environment.desktopEnvironment,
      sessionType: environment.sessionType,
      isTilingWm: environment.isTilingWm,
      tilingWm: environment.tilingWm,
      themePreference: preferences.theme,
      theme,
      density: preferences.density,
      osProfile: preferences.osProfile,
      windowFrame: preferences.windowFrame,
      layout: preferences.layout,
      useSystemAccent: preferences.useSystemAccent,
      accentColor,
      customAccent: preferences.accentColor,
      accentFinish: preferences.accentFinish,
      systemAccentColor,
      prefersReducedMotion,
      prefersHighContrast,
      reducedMotionPreference: preferences.reducedMotion,
      highContrastPreference: preferences.highContrast,
      textScale: preferences.textScale,
      reducedMotionActive,
      highContrastActive,
      chromeMode,
      isPreviewProfile,
      setTheme,
      setDensity,
      setOsProfile,
      setWindowFrame,
      setLayout,
      setUseSystemAccent,
      setAccentColor,
      setAccentFinish,
      setReducedMotion,
      setHighContrast,
      setTextScale,
      resetAppearance,
    }),
    [
      accentColor,
      accentPalette,
      actualOs,
      chromeMode,
      environment,
      isPreviewProfile,
      os,
      preferences.accentColor,
      preferences.accentFinish,
      preferences.density,
      preferences.highContrast,
      preferences.layout,
      preferences.osProfile,
      preferences.reducedMotion,
      preferences.textScale,
      preferences.theme,
      preferences.useSystemAccent,
      preferences.windowFrame,
      prefersHighContrast,
      prefersReducedMotion,
      highContrastActive,
      reducedMotionActive,
      resetAppearance,
      setDensity,
      setOsProfile,
      setTheme,
      setUseSystemAccent,
      setAccentColor,
      setAccentFinish,
      setReducedMotion,
      setHighContrast,
      setTextScale,
      setWindowFrame,
      systemAccentColor,
      tauri,
      theme,
    ]
  );

  return <PlatformContext.Provider value={value}>{children}</PlatformContext.Provider>;
};

export function usePlatform(): PlatformContextValue {
  const value = useContext(PlatformContext);
  if (!value) throw new Error("usePlatform must be used inside PlatformProvider");
  return value;
}
