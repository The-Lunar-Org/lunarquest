#!/usr/bin/env node
/**
 * Generates the official Tauri v2 updater manifest (latest.json) for Cloudflare Pages.
 *
 * Usage:
 *   node scripts/generate-latest-manifest.mjs [target-dir]
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const targetDir = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(root, "cloudflare-web", "sites", "main", "releases");

const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const version = `v${pkg.version}`;
const pubDate = new Date().toISOString();
const origin = "https://lunarquest.pages.dev";

if (!fs.existsSync(targetDir)) {
  fs.mkdirSync(targetDir, { recursive: true });
}

const files = fs.readdirSync(targetDir);

const TARGET_ASSET_PATTERNS = {
  "darwin-aarch64": ["aarch64.dmg", "arm64.dmg", "macos.dmg"],
  "darwin-x86_64": ["x64.dmg", "x86_64.dmg", "macos.dmg"],
  "linux-x86_64": ["amd64.deb", "x86_64.AppImage", ".deb"],
  "windows-x86_64": ["x64-setup.exe", "x86_64-setup.exe", ".exe"],
};

function findFile(patterns) {
  for (const pattern of patterns) {
    // Prefer the file matching the current version
    const versionMatch = files.find(
      (name) =>
        name.includes(pkg.version) &&
        name.includes(pattern) &&
        !name.endsWith(".sig") &&
        !name.endsWith(".txt") &&
        !name.endsWith(".json")
    );
    if (versionMatch) return versionMatch;

    const found = files.find(
      (name) => name.includes(pattern) && !name.endsWith(".sig") && !name.endsWith(".txt") && !name.endsWith(".json")
    );
    if (found) return found;
  }
  return null;
}

function findSignature(binaryName) {
  if (!binaryName) return "";
  const sigFile = `${binaryName}.sig`;
  if (files.includes(sigFile)) {
    return fs.readFileSync(path.join(targetDir, sigFile), "utf8").trim();
  }
  return "";
}

const platforms = {};

for (const [target, patterns] of Object.entries(TARGET_ASSET_PATTERNS)) {
  const binary = findFile(patterns);
  if (binary) {
    platforms[target] = {
      signature: findSignature(binary),
      url: `${origin}/releases/${binary}`,
    };
  } else {
    // Standard convention URL if not yet downloaded
    let fallback = "";
    if (target.startsWith("darwin")) fallback = `LunarQuest_${pkg.version}_aarch64.dmg`;
    else if (target.startsWith("windows")) fallback = `LunarQuest_${pkg.version}_x64-setup.exe`;
    else if (target.startsWith("linux")) fallback = `LunarQuest_${pkg.version}_amd64.deb`;

    platforms[target] = {
      signature: "",
      url: `${origin}/releases/${fallback}`,
    };
  }
}

const manifest = {
  version,
  notes: `LunarQuest ${version} desktop companion release with auto-updater CDN resiliency and quest title localization.`,
  pub_date: pubDate,
  platforms,
};

const jsonContent = JSON.stringify(manifest, null, 2) + "\n";

fs.writeFileSync(path.join(targetDir, "latest.json"), jsonContent);
fs.writeFileSync(path.join(targetDir, "manifest.json"), jsonContent);

console.log(`Generated updater manifests in ${targetDir}:`);
console.log(`- latest.json (v${pkg.version})`);
console.log(`- manifest.json (v${pkg.version})`);
