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
import { execFileSync } from "child_process";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  loadUpdaterPublicKey,
  verifyMinisignPayload,
  verifyMinisignSignatureText,
  trustedCommentBindsVersion,
} from "./minisign-verify.mjs";
import { verifyReleaseSums, writeReleaseSums } from "./release-sums.mjs";
import { assertMacAppVersion } from "./release-app-version.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const version = pkg.version;
const allowMissingPlatforms = process.argv.includes("--allow-missing-platforms");
// The version is interpolated into file names and signer arguments; a strict SemVer check keeps
// it from ever becoming shell/argument injection material.
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  console.error(`Refusing to stage a release with a non-SemVer version: ${version}`);
  process.exit(1);
}
const npx = process.platform === "win32" ? "npx.cmd" : "npx";
const releasesDir = path.join(root, "cloudflare-web", "sites", "main", "releases");
const keyPath = path.join(process.env.HOME || "~", ".tauri", "lunarquest-updater.key");

if (!fs.existsSync(keyPath)) {
  console.error(`Minisign private key not found at ${keyPath}!`);
  process.exit(1);
}

if (!fs.existsSync(releasesDir)) {
  fs.mkdirSync(releasesDir, { recursive: true });
}

console.log(`Packaging & Signing LunarQuest v${version}...`);

// 1. Resolve macOS .app bundle
const candidateAppPaths = [
  path.join(root, "src-tauri/target/release/bundle/macos/LunarQuest.app"),
];

const appPath = candidateAppPaths.find((p) => fs.existsSync(p));

if (appPath) {
  assertMacAppVersion(appPath, version);
  console.log(`Packaging macOS updater archive from ${appPath}...`);
  const tarName = `LunarQuest_${version}_aarch64.app.tar.gz`;
  const tarDest = path.join(releasesDir, tarName);

  // Create tar.gz using native bsdtar/tar preserving permissions.
  // NOTE: no unversioned alias (e.g. LunarQuest.app.tar.gz) is staged — an
  // overwritten, CDN-cached filename is exactly what caused stale-update loops.
  const parentDir = path.dirname(appPath);
  const baseName = path.basename(appPath);
  // macOS bsdtar stores extended attributes as PAX headers; the Tauri updater
  // unpacker rejects those (`failed to unpack _LunarQuest.app`). Strip xattrs and
  // AppleDouble metadata before archiving, and disable COPYFILE_DISABLE files.
  try {
    execFileSync("xattr", ["-cr", appPath], { stdio: "inherit" });
  } catch {
    // xattr is macOS-only; other hosts simply skip it.
  }
  execFileSync(
    "tar",
    ["--no-xattrs", "--no-mac-metadata", "-czf", tarDest, "-C", parentDir, baseName],
    { stdio: "inherit", env: { ...process.env, COPYFILE_DISABLE: "1" } }
  );

  // Sign and cryptographically verify the archive we just created.
  console.log(`Signing macOS updater archive with version ${version}...`);
  ensureSigned(tarDest, { allowResign: true });

  const dmgArm64Dest = path.join(releasesDir, `LunarQuest_${version}_aarch64.dmg`);
  const dmgSource = path.join(root, "src-tauri/target/release/bundle/dmg", `LunarQuest_${version}_aarch64.dmg`);
  if (fs.existsSync(dmgSource)) {
    fs.copyFileSync(dmgSource, dmgArm64Dest);
    console.log(`Signing macOS dmg with version ${version}...`);
    ensureSigned(dmgArm64Dest, { allowResign: true });
  }
} else {
  console.warn("No macOS .app bundle found locally. Skipping macOS packaging.");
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

/**
 * Ensure `file` has a signature that cryptographically covers its CURRENT bytes and binds this
 * release version.
 *
 * Signing only "when a .sig is absent" was the root cause of stale signatures: whenever a build
 * regenerated a payload (for example the `.app.tar.gz` or NSIS `.exe`) the old `.sig` survived,
 * so the published manifest advertised a signature for bytes that no longer existed.
 *
 * Re-signing is only permitted for a payload this script just created (`allowResign`). For every
 * other artifact a mismatched signature is a hard error: re-signing unknown bytes would bless
 * them as this release. The operator must rebuild and re-sign the real artifact.
 */
function ensureSigned(file, { allowResign = false } = {}) {
  const sigPath = `${file}.sig`;
  const existing = verifyMinisignPayload(file, sigPath);
  if (existing.ok && trustedCommentBindsVersion(existing.trustedComment, version)) {
    return;
  }
  if (fs.existsSync(sigPath) && !allowResign) {
    throw new Error(
      `sign-and-stage: ${path.basename(file)} has a signature that does not cover its current bytes ` +
        `(${existing.error}). Refusing to re-sign unknown bytes; rebuild and re-sign this artifact.`
    );
  }
  if (fs.existsSync(sigPath)) {
    console.warn(
     `Re-signing ${path.basename(file)}: this payload was just regenerated by the staging step.`
    );
    fs.rmSync(sigPath, { force: true });
  }
  execFileSync(
    npx,
    ["tauri", "signer", "sign", "-f", keyPath, "-p", "", "--app-version", version, file],
    { stdio: "inherit" }
  );
  const verified = verifyMinisignPayload(file, sigPath);
  if (!verified.ok) {
    throw new Error(
      `sign-and-stage: signing ${path.basename(file)} did not produce a verifiable signature: ${verified.error}`
    );
  }
  if (!trustedCommentBindsVersion(verified.trustedComment, version)) {
    throw new Error(
      `sign-and-stage: signature for ${path.basename(file)} does not bind version ${version}`
    );
  }
}

function unregisterLocalAppBundles() {
  if (process.platform !== "darwin") return;
  const lsregister =
    "/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister";
  const paths = [
    path.join(root, "src-tauri/target/release/bundle/macos/LunarQuest.app"),
    path.join(root, "src-tauri/target/aarch64-apple-darwin/release/bundle/macos/LunarQuest.app"),
    path.join(root, "src-tauri/target/x86_64-apple-darwin/release/bundle/macos/LunarQuest.app"),
    path.join(root, "dist-release/LunarQuest.app"),
  ];
  for (const candidate of paths) {
    if (!fs.existsSync(candidate)) continue;
    try {
      execFileSync(lsregister, ["-u", candidate], { stdio: "ignore" });
    } catch {
      // LaunchServices may already have forgotten it.
    }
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
  if (winCandidates.length === 0 && !allowMissingPlatforms) {
    throw new Error(
      `Pre-publish guard: no Windows installer staged for v${version} ` +
        `(expected LunarQuest_${version}_x64-setup.exe). Build it via the Windows release job first.`
    );
  }
  if (winCandidates.length === 0) {
    console.warn(
      `WARN: staging a partial release without a Windows installer for v${version}; ` +
        "latest.json will advertise only the platforms that actually exist."
    );
  }

  console.log(`Pre-publish guard passed: all v${version} installers verified (filename, embedded version, signature, hash uniqueness).`);
}

// Sign all current version release artifacts, re-signing any whose signature is stale.
const files = fs.readdirSync(releasesDir);
for (const file of files) {
  if (file.endsWith(".sig") || file.endsWith(".txt") || file.endsWith(".json")) continue;
  if (!file.includes(version)) continue;
  ensureSigned(path.join(releasesDir, file));
}

// Pre-publish guard: runs AFTER signing so freshly created .sig files count,
// and BEFORE the manifest/ deploy steps so a mismatch can never ship.
verifyStagedArtifacts();

// 3. Regenerate SHA256SUMS.txt from the exact staged directory (recursive, all artifacts).
console.log("Updating SHA256SUMS.txt...");
const checksumLines = writeReleaseSums(releasesDir);
const checksumFailures = verifyReleaseSums(releasesDir);
if (checksumFailures.length > 0) {
  throw new Error(
    `SHA256SUMS.txt did not describe the staged directory:\n- ${checksumFailures.join("\n- ")}`
  );
}
console.log(`SHA256SUMS.txt now lists ${checksumLines.length} staged artifact(s).`);

// 4. Generate latest.json & manifest.json
console.log("Generating latest.json & manifest.json...");
execFileSync(process.execPath, ["scripts/generate-latest-manifest.mjs", "--strict", ...(allowMissingPlatforms ? ["--allow-missing-platforms"] : [])], {
  cwd: root,
  stdio: "inherit",
});

// 4b. Verify the published manifest itself binds the exact target version, and that every
// signature it advertises cryptographically covers the bytes it points at.
const manifest = JSON.parse(
  fs.readFileSync(path.join(releasesDir, "latest.json"), "utf8")
);
if (manifest.version !== version) {
  throw new Error(
    `Pre-publish guard: latest.json version "${manifest.version}" does not match target "${version}"`
  );
}
const publicKey = loadUpdaterPublicKey();
for (const [target, entry] of Object.entries(manifest.platforms ?? {})) {
  const fileName = entry.url?.split("/").pop() ?? "";
  if (!fileName.includes(version)) {
    throw new Error(
      `Pre-publish guard: latest.json [${target}] points at unversioned/stale artifact "${fileName}"`
    );
  }
  const payloadPath = path.join(releasesDir, fileName);
  if (!fs.existsSync(payloadPath)) {
    throw new Error(`Pre-publish guard: latest.json [${target}] payload ${fileName} is missing`);
  }
  const verified = verifyMinisignSignatureText(payloadPath, entry.signature, publicKey);
  if (!verified.ok) {
    throw new Error(
      `Pre-publish guard: latest.json [${target}] signature does not cover ${fileName}: ${verified.error}`
    );
  }
  if (!trustedCommentBindsVersion(verified.trustedComment, version)) {
    throw new Error(
      `Pre-publish guard: latest.json [${target}] signature does not bind v${version}`
    );
  }
}
console.log(`Manifest verified: latest.json v${manifest.version} signatures cover every artifact.`);

// 5. Test updater integrity
console.log("Running test-updater.mjs test suite...");
execFileSync(process.execPath, ["scripts/test-updater.mjs"], { cwd: root, stdio: "inherit" });

// Keep the development/build copies out of LaunchServices. The installed app in
// /Applications is the only bundle that should appear in Open With dialogs.
unregisterLocalAppBundles();

console.log(`\nRelease staging and auto-updater verification complete for v${version}!`);
