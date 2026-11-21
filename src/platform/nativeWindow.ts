import { useEffect, useState } from "react";
import { Effect, EffectState, getCurrentWindow, type Theme } from "@tauri-apps/api/window";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { isTauriRuntime } from "./detect";
import type {
  ChromeMode,
  PlatformOS,
  ResolvedTheme,
  ThemePreference,
  WindowFramePreference,
} from "./types";

interface ChromeInput {
  actualOs: PlatformOS;
  profile: PlatformOS;
  framePreference: WindowFramePreference;
  isTilingWm: boolean;
}

export function resolveChromeMode({
  actualOs,
  profile,
  framePreference,
  isTilingWm,
}: ChromeInput): ChromeMode {
  if (!isTauriRuntime()) return "web";
  if (profile !== actualOs) return "custom";
  if (actualOs === "windows") return "custom";
  if (actualOs === "macos") return "native";
  if (framePreference === "native") return "native";
  if (framePreference === "integrated") return "custom";
  return isTilingWm ? "custom" : "native";
}

export async function applyNativeTheme(
  preference: ThemePreference,
  resolvedTheme: ResolvedTheme
): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await getCurrentWindow().setTheme(preference === "system" ? null : (resolvedTheme as Theme));
  } catch {
    // The window may be closing or the platform may not support runtime theming.
  }
}

export async function applyNativeChrome(
  actualOs: PlatformOS,
  mode: ChromeMode
): Promise<void> {
  if (!isTauriRuntime() || mode === "web") return;
  try {
    const window = getCurrentWindow();
    await window.setDecorations(mode === "native");
    if (actualOs === "macos" && mode === "native") {
      await window.setTitleBarStyle("overlay");
    }
  } catch {
    // Fall back to whatever decoration state the window already has.
  }
}

export async function applyNativeEffects(
  actualOs: PlatformOS,
  profile: PlatformOS,
  forceOpaque: boolean
): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  const window = getCurrentWindow();

  if (forceOpaque || profile !== actualOs) {
    try {
      await window.clearEffects();
    } catch {
      // No effect was applied.
    }
    return false;
  }

  try {
    if (actualOs === "macos") {
      await window.setEffects({
        effects: [Effect.Sidebar],
        state: EffectState.FollowsWindowActiveState,
        radius: 12,
      });
      return true;
    }

    if (actualOs === "windows") {
      await window.setEffects({ effects: [Effect.Mica] });
      return true;
    }

    await window.clearEffects();
    return false;
  } catch {
    try {
      await window.clearEffects();
    } catch {
      // Opaque CSS surfaces remain the fallback.
    }
    return false;
  }
}

export async function minimizeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().minimize().catch(() => undefined);
}

let lastToggleTime = 0;

export async function toggleMaximizeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  const now = Date.now();
  if (now - lastToggleTime < 500) return;
  lastToggleTime = now;
  await getCurrentWindow().toggleMaximize().catch(() => undefined);
}

export async function closeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().close().catch(() => undefined);
}

export async function startWindowDrag(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().startDragging().catch(() => undefined);
}

export function useWindowMaximized(): boolean {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    if (!isTauriRuntime()) return;

    let disposed = false;
    let unlisten: UnlistenFn | undefined;
    const window = getCurrentWindow();

    window
      .isMaximized()
      .then((value) => {
        if (!disposed) setMaximized(value);
      })
      .catch(() => undefined);

    window
      .onResized(() => {
        window
          .isMaximized()
          .then((value) => {
            if (!disposed) setMaximized(value);
          })
          .catch(() => undefined);
      })
      .then((dispose) => {
        unlisten = dispose;
      })
      .catch(() => undefined);

    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  return maximized;
}

export function subscribeToNativeTheme(
  callback: (theme: ResolvedTheme) => void
): () => void {
  if (!isTauriRuntime()) return () => undefined;

  let disposed = false;
  let unlisten: UnlistenFn | undefined;

  getCurrentWindow()
    .onThemeChanged(({ payload }) => {
      if (!disposed && (payload === "dark" || payload === "light")) callback(payload);
    })
    .then((dispose) => {
      unlisten = dispose;
    })
    .catch(() => undefined);

  return () => {
    disposed = true;
    unlisten?.();
  };
}

export interface VideoCompletionPayload {
  title?: string;
  appId?: string;
  key?: string;
}

export function subscribeToVideoCompletions(
  callback: (payload: VideoCompletionPayload) => void
): () => void {
  if (!isTauriRuntime()) return () => undefined;

  let disposed = false;
  let unlisten: UnlistenFn | undefined;

  listen<VideoCompletionPayload>("lunarquest://video-completed", ({ payload }) => {
    if (!disposed && payload) callback(payload);
  })
    .then((dispose) => {
      unlisten = dispose;
    })
    .catch(() => undefined);

  return () => {
    disposed = true;
    unlisten?.();
  };
}

export function subscribeToMenuCommands(
  callback: (commandId: string) => void
): () => void {
  if (!isTauriRuntime()) return () => undefined;

  let disposed = false;
  let unlisten: UnlistenFn | undefined;

  listen<string>("lunarquest://menu", ({ payload }) => {
    if (!disposed) callback(payload);
  })
    .then((dispose) => {
      unlisten = dispose;
    })
    .catch(() => undefined);

  return () => {
    disposed = true;
    unlisten?.();
  };
}
