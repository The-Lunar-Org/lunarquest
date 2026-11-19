#!/usr/bin/env node
/**
 * Generates the official Tauri v2 updater manifest (latest.json) for Cloudflare Pages / R2.
 *
 * Rules:
 *  - Reads the exact .sig file produced by tauri build.
 *  - Pre-publish validation: Decodes signature as valid base64 and verifies
 *    it contains a minisign header ("untrusted comment:").
 *  - If any signature is missing or invalid, throws an error or omits broken targets.
 *  - NEVER outputs an empty string signature.
 *
 * Usage:
 *   node scripts/generate-latest-manifest.mjs [target-dir] [--strict]
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const strict = args.includes("--strict");
const targetDirArg = args.find((arg) => !arg.startsWith("--"));
const targetDir = targetDirArg
  ? path.resolve(targetDirArg)
  : path.join(root, "cloudflare-web", "sites", "main", "releases");

const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const version = `v${pkg.version}`;
const bareVersion = pkg.version;
const pubDate = new Date().toISOString();
const origin = "https://lunarquest.pages.dev";

if (!fs.existsSync(targetDir)) {
  fs.mkdirSync(targetDir, { recursive: true });
}

const files = fs.readdirSync(targetDir);

/**
 * Tauri v2 updater targets:
 * - macOS Apple Silicon: darwin-aarch64
 * - Windows x64: windows-x86_64
 * - Linux x64: linux-x86_64
 * - macOS Intel fallback: darwin-x86_64 (can mirror aarch64 if universal/rosetta, or x64)
 */
const TARGET_ASSET_PATTERNS = {
  "darwin-aarch64": [
    `LunarQuest_${bareVersion}_aarch64.app.tar.gz`,
    `LunarQuest_${bareVersion}_aarch64.dmg`,
    "aarch64.dmg",
    "arm64.dmg",
  ],
  "windows-x86_64": [
    `LunarQuest_${bareVersion}_x64-setup.exe`,
    `LunarQuest_${bareVersion}_x64_en-US.msi`,
    "-setup.exe",
    ".exe",
  ],
  "linux-x86_64": [
    `LunarQuest_${bareVersion}_amd64.AppImage.tar.gz`,
    `LunarQuest_${bareVersion}_amd64.deb`,
    "amd64.deb",
    ".AppImage",
  ],
  "darwin-x86_64": [
    `LunarQuest_${bareVersion}_x64.app.tar.gz`,
    `LunarQuest_${bareVersion}_x64.dmg`,
    `LunarQuest_${bareVersion}_aarch64.dmg`,
    "x64.dmg",
    "aarch64.dmg",
  ],
};

function validateMinisignSignature(sigStr, fileName) {
  if (!sigStr || !sigStr.trim()) {
    return { ok: false, error: "Empty signature string" };
  }
  const cleanSig = sigStr.trim();
  try {
    const decoded = Buffer.from(cleanSig, "base64").toString("utf8");
    const lines = decoded.trim().split("\n");
    if (lines.length < 4) {
      return { ok: false, error: `Invalid line count in decoded minisign data (${lines.length})` };
    }
    if (!lines[0].startsWith("untrusted comment:")) {
      return { ok: false, error: `Missing 'untrusted comment:' header on line 1: ${lines[0]}` };
    }
    if (!lines[2].startsWith("trusted comment:")) {
      return { ok: false, error: `Missing 'trusted comment:' header on line 3: ${lines[2]}` };
    }
    return { ok: true, signature: cleanSig };
  } catch (err) {
    return { ok: false, error: `Base64 decode failed: ${err.message}` };
  }
}

function findFile(patterns) {
  for (const pattern of patterns) {
    const versionMatch = files.find(
      (name) =>
        name.includes(bareVersion) &&
        name.includes(pattern) &&
        !name.endsWith(".sig") &&
        !name.endsWith(".txt") &&
        !name.endsWith(".json")
    );
    if (versionMatch) return versionMatch;

    const found = files.find(
      (name) =>
        name.includes(pattern) &&
        !name.endsWith(".sig") &&
        !name.endsWith(".txt") &&
        !name.endsWith(".json")
    );
    if (found) return found;
  }
  return null;
}

function readSignature(binaryName) {
  if (!binaryName) return null;
  const sigFile = `${binaryName}.sig`;
  if (!files.includes(sigFile)) {
    return null;
  }
  return fs.readFileSync(path.join(targetDir, sigFile), "utf8").trim();
}

const platforms = {};
const errors = [];

for (const [target, patterns] of Object.entries(TARGET_ASSET_PATTERNS)) {
  const binary = findFile(patterns);
  if (!binary) {
    errors.push(`[${target}] No installer file found matching patterns: ${patterns.join(", ")}`);
    continue;
  }

  const rawSig = readSignature(binary);
  if (!rawSig) {
    errors.push(`[${target}] Missing required signature file: ${binary}.sig`);
    continue;
  }

  const validation = validateMinisignSignature(rawSig, binary);
  if (!validation.ok) {
    errors.push(`[${target}] Signature verification failed for ${binary}.sig: ${validation.error}`);
    continue;
  }

  // Pre-publish validation passed: valid base64 and minisign header verified
  platforms[target] = {
    signature: validation.signature,
    url: `${origin}/releases/${binary}`,
  };
}

if (strict && errors.length > 0) {
  console.error("❌ Manifest generation failed due to strict signature validation errors:");
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

if (errors.length > 0) {
  console.warn("⚠️ Warning: Some targets were skipped or missing valid minisign signatures:");
  for (const err of errors) {
    console.warn(`  - ${err}`);
  }
}

const manifest = {
  version,
  notes: `LunarQuest ${version} desktop companion release.`,
  pub_date: pubDate,
  platforms,
};

const jsonContent = JSON.stringify(manifest, null, 2) + "\n";
fs.writeFileSync(path.join(targetDir, "latest.json"), jsonContent);
fs.writeFileSync(path.join(targetDir, "manifest.json"), jsonContent);

console.log(`✅ Generated valid updater manifests in ${targetDir}:`);
console.log(`- Version: ${version}`);
console.log(`- Valid Signed Platforms: ${Object.keys(platforms).join(", ") || "None"}`);
