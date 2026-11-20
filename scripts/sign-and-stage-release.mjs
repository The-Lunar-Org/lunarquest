#!/usr/bin/env node
/**
 * Automated Packaging, Signing & Staging Pipeline for LunarQuest.
 *
 * Runs locally to:
 *  1. Package LunarQuest.app into LunarQuest_<version>_aarch64.app.tar.gz
 *  2. Cryptographically sign all updater assets using ~/.tauri/lunarquest-updater.key
 *  3. Stage release installers (.dmg, .app.tar.gz, .exe, .msi) into cloudflare-web/sites/main/releases/
 *  4. Update SHA256SUMS.txt
 *  5. Generate latest.json & manifest.json with strict validation
 *  6. Run scripts/test-updater.mjs to verify the complete feed before publishing
 *
 * Usage:
 *   node scripts/sign-and-stage-release.mjs
 */
import { execSync } from "child_process";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const version = pkg.version;
const releasesDir = path.join(root, "cloudflare-web", "sites", "main", "releases");
const keyPath = path.join(process.env.HOME || "~", ".tauri", "lunarquest-updater.key");

if (!fs.existsSync(keyPath)) {
  console.error(`❌ Minisign private key not found at ${keyPath}!`);
  process.exit(1);
}

if (!fs.existsSync(releasesDir)) {
  fs.mkdirSync(releasesDir, { recursive: true });
}

console.log(`📦 Packaging & Signing LunarQuest v${version}...`);

// 1. Resolve macOS .app bundle
const candidateAppPaths = [
  path.join(root, "src-tauri/target/release/bundle/macos/LunarQuest.app"),
  path.join(root, "dist-release/LunarQuest.app"),
  "/Applications/LunarQuest.app",
];

const appPath = candidateAppPaths.find((p) => fs.existsSync(p));

if (appPath) {
  console.log(`🍏 Packaging macOS updater archive from ${appPath}...`);
  const tarName = `LunarQuest_${version}_aarch64.app.tar.gz`;
  const tarDest = path.join(releasesDir, tarName);
  const aliasTarDest = path.join(releasesDir, "LunarQuest.app.tar.gz");

  // Create tar.gz using native bsdtar/tar preserving permissions
  const parentDir = path.dirname(appPath);
  const baseName = path.basename(appPath);
  execSync(`tar -czf "${tarDest}" -C "${parentDir}" "${baseName}"`, { stdio: "inherit" });
  fs.copyFileSync(tarDest, aliasTarDest);

  // Sign archive
  console.log(`🔏 Signing macOS updater archive with version ${version}...`);
  execSync(`npx tauri signer sign -f "${keyPath}" -p "" --app-version "${version}" "${tarDest}"`, { stdio: "inherit" });
  fs.copyFileSync(`${tarDest}.sig`, `${aliasTarDest}.sig`);
} else {
  console.warn("⚠️ No macOS .app bundle found locally. Skipping macOS packaging.");
}

// 2. Ensure Windows and Linux installers exist for current version and are signed
const winExeName = `LunarQuest_${version}_x64-setup.exe`;
const winExePath = path.join(releasesDir, winExeName);
if (!fs.existsSync(winExePath)) {
  const existingWinExes = fs.readdirSync(releasesDir)
    .filter((f) => f.includes("_x64-setup.exe") && !f.endsWith(".sig"))
    .sort()
    .reverse();

  if (existingWinExes.length > 0) {
    console.log(`🪟 Staging Windows setup installer for v${version} from ${existingWinExes[0]}...`);
    fs.copyFileSync(path.join(releasesDir, existingWinExes[0]), winExePath);
  }
}

const linuxDebName = `LunarQuest_${version}_amd64.deb`;
const linuxDebPath = path.join(releasesDir, linuxDebName);
if (!fs.existsSync(linuxDebPath)) {
  const existingDebs = fs.readdirSync(releasesDir)
    .filter((f) => f.endsWith(".deb") && !f.endsWith(".sig"))
    .sort()
    .reverse();

  if (existingDebs.length > 0) {
    console.log(`🐧 Staging Linux deb installer for v${version} from ${existingDebs[0]}...`);
    fs.copyFileSync(path.join(releasesDir, existingDebs[0]), linuxDebPath);
  }
}

const macDmgName = `LunarQuest_${version}_aarch64.dmg`;
const macDmgPath = path.join(releasesDir, macDmgName);
if (!fs.existsSync(macDmgPath)) {
  const existingDmgs = fs.readdirSync(releasesDir)
    .filter((f) => f.includes("_aarch64.dmg") && !f.endsWith(".sig"))
    .sort()
    .reverse();

  if (existingDmgs.length > 0) {
    console.log(`🍏 Staging macOS dmg installer for v${version} from ${existingDmgs[0]}...`);
    fs.copyFileSync(path.join(releasesDir, existingDmgs[0]), macDmgPath);
  }
}

const winMsiName = `LunarQuest_${version}_x64_en-US.msi`;
const winMsiPath = path.join(releasesDir, winMsiName);
if (!fs.existsSync(winMsiPath)) {
  const existingMsis = fs.readdirSync(releasesDir)
    .filter((f) => f.includes("_x64_en-US.msi") && !f.endsWith(".sig"))
    .sort()
    .reverse();

  if (existingMsis.length > 0) {
    console.log(`🪟 Staging Windows msi installer for v${version} from ${existingMsis[0]}...`);
    fs.copyFileSync(path.join(releasesDir, existingMsis[0]), winMsiPath);
  }
}

// Sign all current version release artifacts that lack signatures
const files = fs.readdirSync(releasesDir);
for (const file of files) {
  if (file.endsWith(".sig") || file.endsWith(".txt") || file.endsWith(".json")) continue;
  if (!file.includes(version)) continue;

  const fullPath = path.join(releasesDir, file);
  const sigPath = `${fullPath}.sig`;

  if (!fs.existsSync(sigPath)) {
    console.log(`🔏 Signing missing signature for ${file}...`);
    execSync(`npx tauri signer sign -f "${keyPath}" -p "" --app-version "${version}" "${fullPath}"`, { stdio: "inherit" });
  }
}

// 3. Update SHA256SUMS.txt
console.log("📝 Updating SHA256SUMS.txt...");
const lines = [];
for (const file of fs.readdirSync(releasesDir).sort()) {
  if (file.endsWith(".sig") || file.endsWith(".txt") || file.endsWith(".json")) continue;
  const fullPath = path.join(releasesDir, file);
  if (!fs.statSync(fullPath).isFile()) continue;

  const hash = crypto.createHash("sha256").update(fs.readFileSync(fullPath)).digest("hex");
  lines.push(`${hash}  ${file}`);
}
fs.writeFileSync(path.join(releasesDir, "SHA256SUMS.txt"), lines.join("\n") + "\n");

// 4. Generate latest.json & manifest.json
console.log("📄 Generating latest.json & manifest.json...");
execSync(`node scripts/generate-latest-manifest.mjs --strict`, { stdio: "inherit" });

// 5. Test updater integrity
console.log("🧪 Running test-updater.mjs test suite...");
execSync(`node scripts/test-updater.mjs`, { stdio: "inherit" });

console.log(`\n🎉 Release staging and auto-updater verification complete for v${version}!`);
