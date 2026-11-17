import { invoke } from "@tauri-apps/api/core";
import type { PlatformEnvironment, PlatformOS } from "./types";

interface NavigatorWithUAData extends Navigator {
  userAgentData?: {
    platform?: string;
  };
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function detectWebOS(): PlatformOS {
  if (typeof navigator === "undefined") return "linux";
  const nav = navigator as NavigatorWithUAData;
  const platform = `${nav.userAgentData?.platform ?? nav.platform ?? ""} ${navigator.userAgent}`.toLowerCase();
  if (platform.includes("mac") || platform.includes("darwin") || platform.includes("iphone") || platform.includes("ipad")) {
    return "macos";
  }
  if (platform.includes("windows") || platform.includes("win32")) return "windows";
  return "linux";
}

export function fallbackEnvironment(): PlatformEnvironment {
  return {
    os: detectWebOS(),
    arch: "unknown",
    desktopEnvironment: null,
    sessionType: null,
    isTilingWm: false,
    tilingWm: null,
  };
}

function normalizeOS(value: string): PlatformOS {
  if (value === "macos" || value === "darwin") return "macos";
  if (value === "windows" || value === "win32") return "windows";
  return "linux";
}

export async function getPlatformEnvironment(): Promise<PlatformEnvironment> {
  const fallback = fallbackEnvironment();
  if (!isTauriRuntime()) return fallback;

  try {
    const native = await invoke<PlatformEnvironment>("get_platform_environment");
    return {
      ...native,
      os: normalizeOS(native.os),
      desktopEnvironment: native.desktopEnvironment ?? null,
      sessionType: native.sessionType === "wayland" || native.sessionType === "x11" ? native.sessionType : null,
      isTilingWm: Boolean(native.isTilingWm),
      tilingWm: native.tilingWm ?? null,
    };
  } catch {
    return fallback;
  }
}
