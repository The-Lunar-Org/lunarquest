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
import { verifyMinisignPayload, verifyMinisignSignatureText, trustedCommentBindsVersion } from "./minisign-verify.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const strict = args.includes("--strict");
const targetDirArg = args.find((arg) => !arg.startsWith("--"));
const targetDir = targetDirArg
  ? path.resolve(targetDirArg)
  : path.join(root, "cloudflare-web", "sites", "main", "releases");

const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const bareVersion = pkg.version;
const version = bareVersion; // REQUIRED: bare semver for Tauri v2 updater engine
const pubDate = new Date().toISOString();
const origin = "https://lunarquest.pages.dev";

if (!fs.existsSync(targetDir)) {
  fs.mkdirSync(targetDir, { recursive: true });
}

const files = fs.readdirSync(targetDir);

/**
 * Tauri v2 updater targets:
 * - macOS Apple Silicon: darwin-aarch64 (STRICTLY .app.tar.gz, NEVER .dmg)
 * - Windows x64: windows-x86_64 (.exe installer or .nsis.zip)
 * - Linux x64: linux-x86_64 (.AppImage.tar.gz or .deb)
 * - macOS Intel: darwin-x86_64 (STRICTLY .app.tar.gz, NEVER .dmg)
 */
const TARGET_ASSET_PATTERNS = {
  // Every pattern must resolve to a VERSIONED filename — unversioned aliases
  // (e.g. LunarQuest.app.tar.gz) are overwritten each release and get stuck in
  // CDN caches, serving stale binaries to the updater.
  "darwin-aarch64": [
    `LunarQuest_${bareVersion}_aarch64.app.tar.gz`,
    "_aarch64.app.tar.gz",
    ".app.tar.gz",
  ],
  "windows-x86_64": [
    `LunarQuest_${bareVersion}_x64-setup.exe`,
    `LunarQuest_${bareVersion}_x64-setup.nsis.zip`,
    `LunarQuest_${bareVersion}_x64_en-US.msi`,
    "-setup.exe",
    ".nsis.zip",
  ],
  "linux-x86_64": [
    `LunarQuest_${bareVersion}_amd64.AppImage.tar.gz`,
    `LunarQuest_${bareVersion}_amd64.deb`,
    "amd64.deb",
    ".AppImage.tar.gz",
  ],
  "darwin-x86_64": [
    `LunarQuest_${bareVersion}_x64.app.tar.gz`,
    "_x64.app.tar.gz",
    ".app.tar.gz",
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
    const verMatch = lines[2].match(/version:([^\s]+)/);
    if (!verMatch) {
      return { ok: false, error: `Missing 'version:' in trusted comment on line 3: ${lines[2]}` };
    }
    if (verMatch[1].replace(/^v/, "") !== bareVersion) {
      return {
        ok: false,
        error: `Signature binds version "${verMatch[1]}" which does not match manifest version "${bareVersion}"`,
      };
    }
    return { ok: true, signature: cleanSig };
  } catch (err) {
    return { ok: false, error: `Base64 decode failed: ${err.message}` };
  }
}

function findFile(patterns, pool = files) {
  // 1. Exact match for current bareVersion with existing .sig
  for (const pattern of patterns) {
    const versionMatch = files.find(
      (name) =>
        name.includes(bareVersion) &&
        name.includes(pattern) &&
        !name.endsWith(".sig") &&
        !name.endsWith(".txt") &&
        !name.endsWith(".json")
    );
    if (versionMatch && files.includes(`${versionMatch}.sig`)) return versionMatch;
  }

  // 2. Highest available version candidate with existing .sig
  const candidates = [];
  for (const pattern of patterns) {
    for (const name of pool) {
      if (
        name.includes(pattern) &&
        !name.endsWith(".sig") &&
        !name.endsWith(".txt") &&
        !name.endsWith(".json") &&
        pool.includes(`${name}.sig`)
      ) {
        const verMatch = name.match(/(\d+\.\d+\.\d+)/);
        const ver = verMatch ? verMatch[1] : "0.0.0";
        candidates.push({ name, ver });
      }
    }
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => {
      const pa = a.ver.split(".").map(Number);
      const pb = b.ver.split(".").map(Number);
      return pb[0] - pa[0] || pb[1] - pa[1] || pb[2] - pa[2];
    });
    return candidates[0].name;
  }

  // 3. Fallback to any file matching pattern without sig
  for (const pattern of patterns) {
    const found = pool.find(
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
const allowMissingPlatforms = process.argv.includes("--allow-missing-platforms");
const currentFiles = files.filter((name) => name.includes(bareVersion));

for (const [target, patterns] of Object.entries(TARGET_ASSET_PATTERNS)) {
  const binary = findFile(patterns, currentFiles);
  if (!binary) {
    if (allowMissingPlatforms) {
      console.warn(`[${target}] Skipping target: no v${bareVersion} artifact was built.`);
      continue;
    }
    errors.push(`[${target}] No installer file found matching patterns: ${patterns.join(", ")}`);
    continue;
  }

  // Hard rule: the manifest may ONLY reference an artifact whose filename carries
  // the exact manifest version. A renamed older binary must never be published.
  if (!binary.includes(bareVersion)) {
    if (target.startsWith("linux-")) {
      console.warn(`[${target}] Skipping target: no built artifact for v${bareVersion}`);
      continue;
    }
    errors.push(
      `[${target}] FATAL: ${binary} does not contain version ${bareVersion} in its filename — ` +
        `refusing to publish a possibly stale/renamed installer.`
    );
    continue;
  }

  if (target.startsWith("darwin") && binary.endsWith(".dmg")) {
    errors.push(`[${target}] FATAL: ${binary} is a DMG disk image. Tauri updater on macOS strictly requires an .app.tar.gz archive.`);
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

  // Cryptographic proof that the signature covers THESE bytes. Structural checks alone let a
  // payload regenerated after signing (or an older signed file copied over a newer name) ship.
  const payloadCheck = verifyMinisignPayload(
    path.join(targetDir, binary),
    path.join(targetDir, `${binary}.sig`)
  );
  if (!payloadCheck.ok) {
    errors.push(
      `[${target}] FATAL: ${binary}.sig does not cover the published payload (${payloadCheck.error}). ` +
        `Rebuild and re-sign the ${bareVersion} installer.`
    );
    continue;
  }
  if (!trustedCommentBindsVersion(payloadCheck.trustedComment, bareVersion)) {
    errors.push(`[${target}] FATAL: signature trusted comment does not bind version ${bareVersion}`);
    continue;
  }

  // Pre-publish validation passed: valid base64, minisign header, and payload signature verified
  platforms[target] = {
    signature: validation.signature,
    url: `${origin}/releases/${binary}`,
  };
}

if (strict && errors.length > 0) {
  console.error("Manifest generation failed due to strict signature validation errors:");
  for (const err of errors) {
    console.error(`- ${err}`);
  }
  process.exit(1);
}

if (errors.length > 0) {
  console.warn("Warning: Some targets were skipped or missing valid minisign signatures:");
  for (const err of errors) {
    console.warn(`- ${err}`);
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

console.log(`Generated valid updater manifests in ${targetDir}:`);
console.log(`- Version: ${version}`);
console.log(`- Valid Signed Platforms: ${Object.keys(platforms).join(", ") || "None"}`);
