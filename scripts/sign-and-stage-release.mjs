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

  // Create tar.gz using native bsdtar/tar preserving permissions.
  // NOTE: no unversioned alias (e.g. LunarQuest.app.tar.gz) is staged — an
  // overwritten, CDN-cached filename is exactly what caused stale-update loops.
  const parentDir = path.dirname(appPath);
  const baseName = path.basename(appPath);
  execSync(`tar -czf "${tarDest}" -C "${parentDir}" "${baseName}"`, { stdio: "inherit" });

  // Sign archive
  console.log(`🔏 Signing macOS updater archive with version ${version}...`);
  execSync(`npx tauri signer sign -f "${keyPath}" -p "" --app-version "${version}" "${tarDest}"`, { stdio: "inherit" });
} else {
  console.warn("⚠️ No macOS .app bundle found locally. Skipping macOS packaging.");
}

// 2. Verify every staged installer genuinely belongs to THIS version.
//
// Historical bug: this script used to copy the newest existing installer to the
// new versioned filename when the real build was missing. That shipped a
// byte-identical v1.8.7 Windows setup as "v1.8.8", so installs relaunched into
// the old binary and the updater looped forever. Never stage a renamed binary.
const INSTALLER_PATTERN = /\.(exe|msi|deb|dmg|rpm|appimage|tar\.gz)$/i;

function sha256File(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function embeddedVersionMatches(filePath) {
  const name = path.basename(filePath).toLowerCase();
  const buf = fs.readFileSync(filePath);
  if (name.endsWith(".exe")) {
    // Tauri NSIS embeds VERSIONINFO strings as UTF-16LE.
    return buf.includes(Buffer.from(version, "utf16le"));
  }
  if (name.endsWith(".msi")) {
    // MSI summary/property streams store the version as ASCII.
    return buf.includes(Buffer.from(version, "ascii"));
  }
  // .deb/.dmg/.rpm/.appimage/.tar.gz are compressed containers — the version is
  // not greppable; filename + signature + hash-uniqueness checks cover them.
  return true;
}

function signatureBindsVersion(sigPath) {
  try {
    const decoded = Buffer.from(fs.readFileSync(sigPath, "utf8").trim(), "base64").toString("utf8");
    const trusted = decoded.split("\n").find((line) => line.startsWith("trusted comment:"));
    const match = trusted?.match(/version:([^\s]+)/);
    return match ? match[1].replace(/^v/, "") === version : false;
  } catch {
    return false;
  }
}

function verifyStagedArtifacts() {
  const staged = fs
    .readdirSync(releasesDir)
    .filter((f) => INSTALLER_PATTERN.test(f) && !f.endsWith(".sig"));

  // Hash-uniqueness: two different versioned filenames sharing one SHA-256 means
  // a stale binary was renamed — the exact failure mode that caused the loop.
  const hashToNames = new Map();
  for (const file of staged) {
    // Unversioned aliases carry no version to contradict — skip them here.
    if (!/\d+\.\d+\.\d+/.test(file)) continue;
    const hash = sha256File(path.join(releasesDir, file));
    const list = hashToNames.get(hash) ?? [];
    list.push(file);
    hashToNames.set(hash, list);
  }
  for (const [hash, names] of hashToNames) {
    const distinct = new Set(names.map((n) => n.match(/\d+\.\d+\.\d+/)[0]));
    if (names.length > 1 && distinct.size > 1) {
      throw new Error(
        `Duplicate installer payload detected: ${names.join(", ")} are byte-identical ` +
          `(sha256 ${hash.slice(0, 12)}…). A stale binary was renamed to a new version — ` +
          `rebuild the real ${version} installer instead of copying an older one.`
      );
    }
  }

  // Per-artifact checks for everything claiming to be the current version.
  for (const file of staged) {
    const fileVersion = file.match(/(\d+\.\d+\.\d+)/)?.[1];
    if (!fileVersion || fileVersion !== version) continue;

    const fullPath = path.join(releasesDir, file);
    const sigPath = `${fullPath}.sig`;
    if (!fs.existsSync(sigPath)) {
      throw new Error(`Pre-publish guard: ${file} has no signature file ${file}.sig`);
    }
    if (!signatureBindsVersion(sigPath)) {
      throw new Error(
        `Pre-publish guard: ${file}.sig does not bind version ${version} — signature/version mismatch`
      );
    }
    if (!embeddedVersionMatches(fullPath)) {
      throw new Error(
        `Pre-publish guard: ${file} does not embed version ${version} in its binary metadata ` +
          `(it is almost certainly a renamed older build)`
      );
    }
  }

  // The updater-critical Windows NSIS installer must exist for this exact version.
  const winCandidates = staged.filter(
    (f) => f.includes(version) && (f.endsWith("_x64-setup.exe") || f.endsWith(".nsis.zip") || f.includes("_x64_en-US.msi"))
  );
  if (winCandidates.length === 0) {
    throw new Error(
      `Pre-publish guard: no Windows installer staged for v${version} ` +
        `(expected LunarQuest_${version}_x64-setup.exe). Build it via the Windows release job first.`
    );
  }

  console.log(`🛡️  Pre-publish guard passed: all v${version} installers verified (filename, embedded version, signature, hash uniqueness).`);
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

// Pre-publish guard: runs AFTER signing so freshly created .sig files count,
// and BEFORE the manifest/ deploy steps so a mismatch can never ship.
verifyStagedArtifacts();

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

// 4b. Verify the published manifest itself binds the exact target version.
const manifest = JSON.parse(
  fs.readFileSync(path.join(releasesDir, "latest.json"), "utf8")
);
if (manifest.version !== version) {
  throw new Error(
    `Pre-publish guard: latest.json version "${manifest.version}" does not match target "${version}"`
  );
}
for (const [target, entry] of Object.entries(manifest.platforms ?? {})) {
  const fileName = entry.url?.split("/").pop() ?? "";
  if (!fileName.includes(version)) {
    throw new Error(
      `Pre-publish guard: latest.json [${target}] points at unversioned/stale artifact "${fileName}"`
    );
  }
}
console.log(`🛡️  Manifest verified: latest.json v${manifest.version} references only v${version} artifacts.`);

// 5. Test updater integrity
console.log("🧪 Running test-updater.mjs test suite...");
execSync(`node scripts/test-updater.mjs`, { stdio: "inherit" });

console.log(`\n🎉 Release staging and auto-updater verification complete for v${version}!`);
