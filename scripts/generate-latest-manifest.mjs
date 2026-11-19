#!/usr/bin/env node
/**
 * Generates the official Tauri v2 updater manifest (`latest.json`) for Cloudflare Pages.
 *
 * Rules that make the feed actually installable:
 *  - `version` is a bare SemVer (no leading `v`); Tauri parses it with `semver::Version`.
 *  - Each platform points at the *updater bundle* Tauri's `createUpdaterArtifacts` produces
 *    (`.app.tar.gz`, `-setup.exe`, `.AppImage.tar.gz`) — never the raw `.dmg`/`.deb` installers.
 *  - `signature` is the contents of the sibling `<artifact>.sig`. A platform with no signature
 *    is omitted rather than published with an empty one (which would fail verification).
 *  - Artifacts larger than Cloudflare Pages' 25 MiB cap are omitted (e.g. the Linux AppImage
 *    bundle, which must be hosted elsewhere such as R2).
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
const version = pkg.version; // REQUIRED: bare semver, no "v" prefix
const pubDate = new Date().toISOString();
const origin = "https://lunarquest.pages.dev";

const MAX_PAGES_BYTES = 25 * 1024 * 1024; // Cloudflare Pages per-file hard limit

if (!fs.existsSync(targetDir)) {
  fs.mkdirSync(targetDir, { recursive: true });
}

const files = fs.readdirSync(targetDir).filter((name) => !name.endsWith(".sig"));

/** Tauri target -> matcher for the updater bundle it consumes. */
const TARGETS = {
  "darwin-aarch64": /\.app\.tar\.gz$/,
  "windows-x86_64": /-setup\.exe$/,
  "linux-x86_64": /\.AppImage\.tar\.gz$/,
};

function pickArtifact(matcher) {
  const candidates = files.filter((name) => matcher.test(name));
  // Prefer a version-stamped filename when both exist.
  return candidates.find((name) => name.includes(version)) ?? candidates[0] ?? null;
}

function readSignature(artifact) {
  const sigPath = path.join(targetDir, `${artifact}.sig`);
  if (!fs.existsSync(sigPath)) return "";
  return fs.readFileSync(sigPath, "utf8").trim();
}

const platforms = {};
const omitted = [];

for (const [target, matcher] of Object.entries(TARGETS)) {
  const artifact = pickArtifact(matcher);
  if (!artifact) {
    omitted.push(`${target}: no updater bundle staged`);
    continue;
  }

  const bytes = fs.statSync(path.join(targetDir, artifact)).size;
  if (bytes > MAX_PAGES_BYTES) {
    omitted.push(`${target}: ${artifact} is ${(bytes / 1024 / 1024).toFixed(1)} MiB (> 25 MiB Pages cap)`);
    continue;
  }

  const signature = readSignature(artifact);
  if (!signature) {
    omitted.push(`${target}: missing ${artifact}.sig (no signing key during build)`);
    continue;
  }

  platforms[target] = { signature, url: `${origin}/releases/${artifact}` };
}

const manifest = {
  version,
  notes: `LunarQuest ${version}`,
  pub_date: pubDate,
  platforms,
};

const jsonContent = JSON.stringify(manifest, null, 2) + "\n";
fs.writeFileSync(path.join(targetDir, "latest.json"), jsonContent);
fs.writeFileSync(path.join(targetDir, "manifest.json"), jsonContent);

console.log(`Generated updater manifests in ${targetDir}`);
console.log(`- version: ${version}`);
console.log(`- platforms: ${Object.keys(platforms).join(", ") || "(none)"}`);
if (omitted.length > 0) {
  console.warn("Omitted targets:");
  for (const reason of omitted) console.warn(`  - ${reason}`);
}
