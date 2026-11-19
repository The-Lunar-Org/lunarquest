#!/usr/bin/env node
/**
 * Strict LunarQuest version governor.
 *
 *   pnpm release:patch   -> x.y.z -> x.y.(z+1)   (bug fixes, hardening, docs)
 *   pnpm release:major   -> x.y.z -> x.(y+1).0   (major feature updates)
 *   node scripts/bump-version.mjs 1.5.0          (explicit override)
 *
 * Keeps a single exact version string in sync across every release surface:
 * package.json, tauri.conf.json, Cargo manifests/locks, the extension, the
 * desktop UI strings, the landing content, the CLI installers, and the hosted
 * downloads page. Changelog prose and built artifacts are handled separately.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function fail(message) {
  console.error(`bump-version: ${message}`);
  process.exit(1);
}

function read(rel) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

function write(rel, content) {
  fs.writeFileSync(path.join(root, rel), content);
}

function replaceAll(rel, from, to) {
  if (!fs.existsSync(path.join(root, rel))) return false;
  const next = read(rel).split(from).join(to);
  if (next === read(rel)) return false;
  write(rel, next);
  return true;
}

function compareVersions(a, b) {
  const left = a.split(".").map(Number);
  const right = b.split(".").map(Number);
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) return left[index] - right[index];
  }
  return 0;
}

function nextVersion(current, mode) {
  if (/^\d+\.\d+\.\d+$/.test(mode)) return mode;
  const parts = current.split(".").map(Number);
  if (mode === "patch") return `${parts[0]}.${parts[1]}.${parts[2] + 1}`;
  if (mode === "major") return `${parts[0]}.${parts[1] + 1}.0`;
  fail(`unknown mode "${mode}" (use patch, major, or an explicit x.y.z)`);
  return current;
}

// --- Resolve versions -------------------------------------------------------
const pkg = JSON.parse(read("package.json"));
const current = pkg.version;
if (!/^\d+\.\d+\.\d+$/.test(current)) fail(`package.json version "${current}" is not SemVer`);

const mode = process.argv[2] || "patch";
const next = nextVersion(current, mode);
if (next === current) fail(`next version equals current (${current})`);
if (compareVersions(next, current) <= 0) {
  fail(`refusing to bump backwards: ${current} -> ${next}`);
}

const oldV = `v${current}`;
const newV = `v${next}`;

// --- JSON manifests ---------------------------------------------------------
replaceAll("package.json", `"version": "${current}"`, `"version": "${next}"`);
replaceAll("cloudflare-web/package.json", `"version": "${current}"`, `"version": "${next}"`);
replaceAll("src-tauri/tauri.conf.json", `"version": "${current}"`, `"version": "${next}"`);
replaceAll("lunarquest-extension/manifest.json", `"version": "${current}"`, `"version": "${next}"`);

// --- Cargo manifests (package version only, line-anchored) ------------------
replaceAll("src-tauri/Cargo.toml", `\nversion = "${current}"`, `\nversion = "${next}"`);
for (const runner of ["macos", "windows", "linux"]) {
  replaceAll(`runners/${runner}/Cargo.toml`, `\nversion = "${current}"`, `\nversion = "${next}"`);
}

// --- Cargo.lock package blocks ---------------------------------------------
function bumpLock(rel, packageName) {
  if (!fs.existsSync(path.join(root, rel))) return;
  const lock = read(rel);
  const escaped = packageName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(
    `(\\[\\[package\\]\\]\\r?\\nname = "${escaped}"\\r?\\nversion = ")${current.replace(/\./g, "\\.")}(")`
  );
  if (!pattern.test(lock)) return;
  write(rel, lock.replace(pattern, `$1${next}$2`));
}

bumpLock("src-tauri/Cargo.lock", "lunarquest");
for (const runner of ["macos", "windows", "linux"]) {
  bumpLock(`runners/${runner}/Cargo.lock`, `lunarquest-runner-${runner}`);
}

// --- Desktop UI / backend strings ------------------------------------------
replaceAll("src-tauri/src/lib.rs", `LunarQuest-Desktop-App/${current}`, `LunarQuest-Desktop-App/${next}`);
replaceAll("src-tauri/src/lib.rs", `"version": "${oldV}"`, `"version": "${newV}"`);
replaceAll("src/data/changelog.ts", `export const CURRENT_VERSION = "${current}";`, `export const CURRENT_VERSION = "${next}";`);
replaceAll("lunarquest-extension/popup.html", oldV, newV);

// --- Landing content (installer version + derived app version) --------------
replaceAll("src/landing/content.ts", `export const INSTALLER_VERSION = "${current}"`, `export const INSTALLER_VERSION = "${next}"`);

// --- CLI installers ---------------------------------------------------------
replaceAll("cloudflare-web/public/install.sh", oldV, newV);
replaceAll("cloudflare-web/public/install.sh", current, next);
replaceAll("cloudflare-web/public/install.ps1", oldV, newV);
replaceAll("cloudflare-web/public/install.ps1", current, next);

// --- Hosted downloads page (filenames, eyebrow, meta) -----------------------
replaceAll("cloudflare-web/sites/main/downloads/index.html", current, next);

// --- README (release badge, heading, download filenames only) ---------------
replaceAll("README.md", `Release-${oldV}`, `Release-${newV}`);
replaceAll("README.md", `Downloads (${oldV} Release)`, `Downloads (${newV} Release)`);
replaceAll("README.md", `LunarQuest_${current}_`, `LunarQuest_${next}_`);
replaceAll("README.md", `LunarQuest-${current}-`, `LunarQuest-${next}-`);

console.log(`bump-version: ${current} -> ${next} (${mode})`);
console.log("Next: update CHANGELOG.md, the in-app changelog, and landing release notes.");
