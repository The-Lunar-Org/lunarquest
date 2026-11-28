/**
 * Keep exactly one LunarQuest bundle registered with LaunchServices.
 *
 * Release builds, mounted DMGs, and temp staging copies all register themselves as apps.
 * The macOS Open dialog then shows several identical LunarQuest icons. The installed
 * /Applications/LunarQuest.app is the only bundle users should see; every other registered
 * path is unregistered (the files are not touched).
 */
import { execFileSync } from "node:child_process";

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

/** Unregister every non-installed LunarQuest bundle. Returns the removed paths. */
export function unregisterDuplicateLunarQuestBundles() {
  const duplicates = findDuplicateLunarQuestBundles();
  for (const bundle of duplicates) {
    try {
      execFileSync(LSREGISTER, ["-u", bundle], { stdio: "ignore" });
    } catch {
      // LaunchServices may already have forgotten it.
    }
  }
  return duplicates;
}
