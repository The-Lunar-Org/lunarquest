/**
 * Verify that a macOS .app bundle really is the version we are about to sign.
 *
 * The updater archive used to be built from the first existing `.app` (including
 * `/Applications/LunarQuest.app`), then signed with the *new* version's trusted comment.
 * A stale bundle therefore shipped as a new release. The filename and the minisign
 * signature cannot prove the contents, so read the bundle's own Info.plist.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

/** Read CFBundleShortVersionString from an XML or binary Info.plist. Returns "" if absent. */
export function readMacAppVersion(appPath) {
  const plistPath = path.join(appPath, "Contents", "Info.plist");
  let text;
  try {
    text = fs.readFileSync(plistPath, "utf8");
  } catch {
    return "";
  }
  const match = text.match(
    /<key>\s*CFBundleShortVersionString\s*<\/key>\s*<string>([^<]*)<\/string>/i
  );
  if (match) return match[1].trim();

  // Tauri normally emits XML, but a binary plist is valid. Only macOS can decode it.
  if (process.platform === "darwin") {
    try {
      return execFileSync(
        "/usr/libexec/PlistBuddy",
        ["-c", "Print :CFBundleShortVersionString", plistPath],
        { encoding: "utf8" }
      ).trim();
    } catch {
      return "";
    }
  }
  return "";
}

/**
 * Fail closed unless the bundle's embedded version matches the release being staged.
 * Throws an error suitable for aborting the signing run.
 */
export function assertMacAppVersion(appPath, expectedVersion) {
  const actual = readMacAppVersion(appPath);
  if (!actual) {
    throw new Error(
      `Refusing to package ${appPath}: no readable CFBundleShortVersionString in Contents/Info.plist.`
    );
  }
  if (actual !== expectedVersion) {
    throw new Error(
      `Refusing to package a ${actual} app as ${expectedVersion}: the bundle contents do not ` +
        `match the release version. Rebuild LunarQuest.app instead of reusing an older copy.`
    );
  }
  return actual;
}
