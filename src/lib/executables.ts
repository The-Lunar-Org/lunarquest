import { GameEntry, GameExecutable } from "../types";

export type HostPlatform = "darwin" | "win32" | "linux";

export type LaunchStrategy =
  | {
      kind: "native";
      execName: string;
      platform: HostPlatform;
      /** Set when a Win32 manifest path is emulated on macOS/Linux (cross-OS runner). */
      emulatedOs?: "win32";
    }
  | { kind: "ipc-fallback"; reason: "win32-only" | "no-native" | "manual" };

export type OsSupportTone = "native" | "fallback" | "unsupported";

export interface OsSupport {
  label: string;
  tone: OsSupportTone;
  /** Exact path being emulated, or a short explanation for the fallback. */
  detail: string;
  strategy: LaunchStrategy;
}

export function normalizePlatform(osName?: string): HostPlatform {
  if (!osName) return "darwin";
  const lower = osName.toLowerCase();
  if (lower.includes("mac") || lower.includes("darwin")) return "darwin";
  if (lower.includes("win")) return "win32";
  if (lower.includes("linux")) return "linux";
  return "darwin";
}

export function validExecutables(game: GameEntry): GameExecutable[] {
  return (game.executables || []).filter(
    (executable) =>
      executable.name &&
      !executable.name.includes(":") &&
      !executable.name.includes("*") &&
      !executable.name.includes("?")
  );
}

export function nativeExecutables(game: GameEntry, platform: HostPlatform): GameExecutable[] {
  const native = validExecutables(game).filter((executable) => executable.os === platform);
  // Prefer real game binaries over store launchers; launchers are listed last.
  return [
    ...native.filter((executable) => !executable.is_launcher),
    ...native.filter((executable) => executable.is_launcher),
  ];
}

export function displayExecName(raw: string): string {
  const stripped = raw.trim().replace(/^[><]+/, "");
  const parts = stripped.split(/[/\\]/);
  return parts[parts.length - 1] || stripped;
}

/** List of anti-cheat protected executable names and stems (case-insensitive) */
export const ANTI_CHEAT_PROTECTED_STEMS = [
  "valorant-win64-shipping.exe",
  "valorant.exe",
  "league of legends.exe",
  "leagueclient.exe",
  "vgc.exe",
  "vgtray.exe",
  "easyanticheat.exe",
  "easyanticheat_eos.exe",
  "beservice.exe",
  "beservice_x64.exe",
  "faceitclient.exe",
  "eaanticheat.gameservice.exe",
  "cod.exe",
  "cs2.exe",
  "r5apex.exe",
  "fortniteclient-win64-shipping.exe",
  "destiny2.exe",
  "rainbowsix.exe",
  "rainbowsix_vulkan.exe",
];

export function isAntiCheatProtected(execName?: string): boolean {
  if (!execName) return false;
  const lower = execName.toLowerCase().trim();
  const filename = displayExecName(lower);
  const stem = filename.endsWith(".exe") ? filename : `${filename}.exe`;
  return ANTI_CHEAT_PROTECTED_STEMS.some(
    (protectedStem) => filename === protectedStem || stem === protectedStem || lower.endsWith(protectedStem)
  );
}

/** Executables that may be materialised on this host, including emulated Win32 paths. */
export function launchExecutables(game: GameEntry, platform: HostPlatform): GameExecutable[] {
  const native = nativeExecutables(game, platform);
  if (native.length > 0 || platform === "win32") return native;
  const win32 = validExecutables(game).filter((executable) => executable.os === "win32");
  return [
    ...win32.filter((executable) => !executable.is_launcher),
    ...win32.filter((executable) => executable.is_launcher),
  ];
}

/** Decide how a Quest should actually be run on this host. */
export function resolveLaunch(
  game: GameEntry,
  platform: HostPlatform,
  preferred?: string
): LaunchStrategy {
  const native = nativeExecutables(game, platform);
  if (native.length > 0) {
    const chosen = (preferred && native.find((executable) => executable.name === preferred)) || native[0];
    // Anti-Cheat Hardening: Never attempt native runner spawning for anti-cheat protected titles.
    if (isAntiCheatProtected(chosen.name) || isAntiCheatProtected(game.name)) {
      return { kind: "ipc-fallback", reason: "no-native" };
    }
    return { kind: "native", execName: chosen.name, platform };
  }

  // Cross-OS Win32-path emulation: macOS/Linux have no native entry for many campaigns, but
  // Discord still publishes the canonical Win32 executable path. We emulate that exact path with
  // the verified native runner rather than degrading to a broken Direct-IPC-only fallback.
  const win32 = validExecutables(game).filter((executable) => executable.os === "win32");
  if ((platform === "darwin" || platform === "linux") && win32.length > 0) {
    const chosen =
      (preferred && win32.find((executable) => executable.name === preferred)) ||
      win32.find((executable) => !executable.is_launcher) ||
      win32[0];
    if (isAntiCheatProtected(chosen.name) || isAntiCheatProtected(game.name)) {
      return { kind: "ipc-fallback", reason: "no-native" };
    }
    return { kind: "native", execName: chosen.name, platform, emulatedOs: "win32" };
  }
  return { kind: "ipc-fallback", reason: "no-native" };
}

export function osSupport(game: GameEntry, platform: HostPlatform): OsSupport {
  const strategy = resolveLaunch(game, platform);
  if (strategy.kind === "native") {
    if (strategy.emulatedOs === "win32") {
      return {
        label: platform === "darwin" ? "Win32 runner · macOS" : "Win32 runner · Linux",
        tone: "native",
        detail: `Emulated Win32 process path · ${strategy.execName}`,
        strategy,
      };
    }
    const label =
      platform === "darwin" ? "Native macOS" : platform === "win32" ? "Native Windows" : "Native Linux";
    return { label, tone: "native", detail: strategy.execName, strategy };
  }

  const hasWin32 = validExecutables(game).some((executable) => executable.os === "win32");
  if (hasWin32) {
    // Win32 manifests are emulated now; this branch is reserved for anti-cheat protected titles
    // or an explicit user choice to use Direct IPC.
    return {
      label: "IPC only",
      tone: "fallback",
      detail: "Protected or manual Direct Discord IPC session",
      strategy,
    };
  }
  return {
    label: "No native build",
    tone: "unsupported",
    detail: "Not detectable on this OS",
    strategy,
  };
}
