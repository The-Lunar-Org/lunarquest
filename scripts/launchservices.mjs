/**
 * Keep exactly one LunarQuest bundle registered with LaunchServices.
 *
 * Release builds, mounted DMGs, and temp staging copies all register themselves as apps.
 * The macOS Open dialog then shows several identical LunarQuest icons. The installed
 * /Applications/LunarQuest.app is the only bundle users should see; every other registered
 * path is unregistered (the files are not touched).
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";

const LSREGISTER =
  "/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister";

export const INSTALLED_APP = "/Applications/LunarQuest.app";

function isLunarQuestBundle(path) {
  return /\/LunarQuest(?: \d+)?\.app$/.test(path);
}

/** Return every registered LunarQuest bundle path except the installed app. */
export function findDuplicateLunarQuestBundles() {
  if (process.platform !== "darwin") return [];
  let dump = "";
  try {
    dump = execFileSync(LSREGISTER, ["-dump"], {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return [];
  }
  const found = new Set();
  for (const line of dump.split("\n")) {
    const match = line.match(/^\s*path:\s+(.*?)(?:\s+\(0x[0-9a-f]+\))?\s*$/i);
    if (!match) continue;
    const candidate = match[1].trim();
    if (candidate === INSTALLED_APP || !isLunarQuestBundle(candidate)) continue;
    found.add(candidate);
  }
  return [...found];
}

/** True for generated build/staging copies that can be safely deleted. */
export function isBuildCopy(path) {
  return (
    /\/src-tauri\/target\/.*\/bundle\/macos\/LunarQuest\.app$/.test(path) ||
    /\/dist-release\/LunarQuest\.app$/.test(path) ||
    /\/private\/tmp\/.*\/LunarQuest\.app$/.test(path) ||
    /\/\.local\/share\/opencode\/worktree\/.*\/dist-release\/LunarQuest\.app$/.test(path) ||
    /\/\.Trash\/LunarQuest(?: \d+)?\.app$/.test(path)
  );
}

/** Unregister every non-installed LunarQuest bundle. Returns the removed paths. */
export function unregisterDuplicateLunarQuestBundles({ removeBuildCopies = false } = {}) {
  const duplicates = findDuplicateLunarQuestBundles();
  for (const bundle of duplicates) {
    try {
      execFileSync(LSREGISTER, ["-u", bundle], { stdio: "ignore" });
    } catch {
      // LaunchServices may already have forgotten it.
    }
    if (removeBuildCopies && isBuildCopy(bundle)) {
      try {
        fs.rmSync(bundle, { recursive: true, force: true });
      } catch {
        // A running or read-only copy may refuse removal.
      }
    }
  }
  return duplicates;
}
