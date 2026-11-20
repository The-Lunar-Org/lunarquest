/**
 * Runtime app version lookup.
 *
 * The compiled binary's version (tauri.conf.json / Cargo.toml) is the single
 * source of truth at runtime. CURRENT_VERSION from the changelog module is only
 * a build-time fallback for non-Tauri contexts (tests, plain browser preview).
 */

import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { CURRENT_VERSION } from "../data/changelog";

let cachedVersion: string | null = null;

export async function getAppVersion(): Promise<string> {
  if (cachedVersion) return cachedVersion;
  try {
    const version = await getVersion();
    if (version) {
      cachedVersion = version;
      return version;
    }
  } catch {
    // Not running inside Tauri (browser preview / tests) — fall through.
  }
  return CURRENT_VERSION;
}

export function useAppVersion(): string {
  const [version, setVersion] = useState<string>(CURRENT_VERSION);
  useEffect(() => {
    let alive = true;
    void getAppVersion().then((resolved) => {
      if (alive) setVersion(resolved);
    });
    return () => {
      alive = false;
    };
  }, []);
  return version;
}
