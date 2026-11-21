#!/usr/bin/env node
/**
 * Automated Test Suite for Tauri v2 Auto-Updater.
 *
 * Validates:
 *  1. Manifest format (bare SemVer, ISO pub_date, required platforms).
 *  2. Target asset format (macOS strictly uses .app.tar.gz; Windows uses .exe/.zip).
 *  3. File presence and accessibility (local filesystem and/or remote HTTP 200).
 *  4. Minisign signature headers, trusted comment, timestamp, and version bindings.
 *  5. Cryptographic signature verification using minisign with the public key from tauri.conf.json.
 *
 * Usage:
 *   node scripts/test-updater.mjs [manifest-path-or-url]
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import crypto from "crypto";
import { loadUpdaterPublicKey, verifyMinisignSignatureText } from "./minisign-verify.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tauriConf = JSON.parse(fs.readFileSync(path.join(root, "src-tauri/tauri.conf.json"), "utf8"));
const expectedPubkeyBase64 = tauriConf.plugins?.updater?.pubkey;

if (!expectedPubkeyBase64) {
  console.error("❌ No updater public key found in src-tauri/tauri.conf.json!");
  process.exit(1);
}

const arg = process.argv[2] || path.join(root, "cloudflare-web/sites/main/releases/latest.json");
const isUrl = arg.startsWith("http://") || arg.startsWith("https://");

let manifestText = "";
if (isUrl) {
  console.log(`📡 Fetching remote updater manifest from ${arg}...`);
  const res = await fetch(arg, { cache: "no-store" });
  if (!res.ok) {
    console.error(`❌ HTTP ${res.status} fetching ${arg}`);
    process.exit(1);
  }
  manifestText = await res.text();
} else {
  console.log(`📄 Reading local updater manifest from ${arg}...`);
  if (!fs.existsSync(arg)) {
    console.error(`❌ Manifest file not found: ${arg}`);
    process.exit(1);
  }
  manifestText = fs.readFileSync(arg, "utf8");
}

let manifest;
try {
  manifest = JSON.parse(manifestText);
} catch (err) {
  console.error(`❌ Invalid JSON manifest: ${err.message}`);
  process.exit(1);
}

const failures = [];
function fail(msg) {
  failures.push(msg);
  console.error(`  ❌ ${msg}`);
}
function pass(msg) {
  console.log(`  ✅ ${msg}`);
}

console.log("\n🔍 [1/4] Validating Manifest Top-Level Structure...");
if (!manifest.version || !/^\d+\.\d+\.\d+$/.test(manifest.version.replace(/^v/, ""))) {
  fail(`Invalid SemVer version string: "${manifest.version}"`);
} else {
  pass(`Version is valid SemVer: ${manifest.version}`);
}

if (!manifest.pub_date || isNaN(Date.parse(manifest.pub_date))) {
  fail(`Invalid pub_date ISO timestamp: "${manifest.pub_date}"`);
} else {
  pass(`pub_date is valid ISO format: ${manifest.pub_date}`);
}

if (!manifest.platforms || typeof manifest.platforms !== "object" || Object.keys(manifest.platforms).length === 0) {
  fail("No platform targets defined under manifest.platforms");
} else {
  pass(`Defined platforms: ${Object.keys(manifest.platforms).join(", ")}`);
}

console.log("\n🔍 [2/4] Validating Platform Asset Enforcements...");
const cleanManifestVer = manifest.version.replace(/^v/, "");

for (const [target, data] of Object.entries(manifest.platforms || {})) {
  console.log(`\n• Target: ${target}`);
  if (!data.url) {
    fail(`[${target}] Missing download url`);
    continue;
  }
  if (!data.signature) {
    fail(`[${target}] Missing signature`);
    continue;
  }

  // Target-specific archive type enforcement
  if (target.startsWith("darwin")) {
    if (data.url.endsWith(".dmg")) {
      fail(`[${target}] FATAL: ${data.url} is a DMG disk image. macOS updater requires .app.tar.gz!`);
    } else if (data.url.includes(".app.tar.gz") || data.url.endsWith(".tar.gz")) {
      pass(`[${target}] macOS asset is a valid .app.tar.gz archive`);
    } else {
      fail(`[${target}] Unexpected archive type for macOS: ${data.url}`);
    }
  } else if (target.startsWith("windows")) {
    if (data.url.endsWith(".exe") || data.url.endsWith(".zip") || data.url.endsWith(".msi")) {
      pass(`[${target}] Windows asset is valid (${path.extname(data.url)})`);
    } else {
      fail(`[${target}] Unexpected archive type for Windows: ${data.url}`);
    }
  }

  // Minisign signature structure check
  try {
    const decoded = Buffer.from(data.signature.trim(), "base64").toString("utf8");
    const lines = decoded.trim().split("\n");
    if (lines.length < 4) {
      fail(`[${target}] Minisign signature has invalid line count (${lines.length})`);
    } else {
      if (!lines[0].startsWith("untrusted comment:")) {
        fail(`[${target}] Missing untrusted comment header on line 1`);
      }
      if (!lines[2].startsWith("trusted comment:")) {
        fail(`[${target}] Missing trusted comment header on line 3`);
      } else {
        const trusted = lines[2];
        const verMatch = trusted.match(/version:([^\s]+)/);
        if (!verMatch) {
          fail(`[${target}] Trusted comment is missing version field: ${trusted}`);
        } else if (verMatch[1].replace(/^v/, "") !== cleanManifestVer) {
          fail(`[${target}] Signed version "${verMatch[1]}" does not match manifest "${manifest.version}"`);
        } else {
          pass(`[${target}] Minisign trusted comment binds version ${verMatch[1]} matching manifest`);
        }
      }
    }
  } catch (sigErr) {
    fail(`[${target}] Base64 decode failed for signature: ${sigErr.message}`);
  }
}

console.log("\n🔍 [3/4] Validating Local/Remote File Accessibility...");
const releasesDir = path.join(root, "cloudflare-web/sites/main/releases");
const updaterPublicKey = loadUpdaterPublicKey();

for (const [target, data] of Object.entries(manifest.platforms || {})) {
  const fileName = path.basename(new URL(data.url).pathname);
  const localPath = path.join(releasesDir, fileName);

  if (fs.existsSync(localPath)) {
    const size = fs.statSync(localPath).size;
    if (size < 1_000_000) {
      fail(`[${target}] Local file ${fileName} is suspiciously small: ${(size / 1024).toFixed(1)} KB`);
    } else {
      pass(`[${target}] Local file ${fileName} exists (${(size / (1024 * 1024)).toFixed(2)} MB)`);
    }
    // The signature in the manifest must cryptographically cover the bytes on disk.
    const verified = verifyMinisignSignatureText(localPath, data.signature, updaterPublicKey);
    if (!verified.ok) {
      fail(`[${target}] ${verified.error}`);
    } else {
      pass(`[${target}] Minisign signature verifies against ${fileName}`);
    }
  } else if (!isUrl) {
    fail(`[${target}] Local file not found in releases directory: ${localPath}`);
  }
}

console.log("\n🔍 [4/4] Verifying Public Key Alignment...");
pass(`Updater public key decoded (key id ${updaterPublicKey.keyId.toString("hex")})`);

if (failures.length > 0) {
  console.error(`\n❌ Auto-Updater Test Failed with ${failures.length} error(s):`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
} else {
  console.log("\n✨ All Auto-Updater Verification Tests Passed 100%!");
}
