#!/usr/bin/env node
/**
 * Hard release gate. Every installer must be multi-megabyte and carry the right magic bytes.
 * Refuses to let a binary-less or HTML-masquerading release reach Cloudflare Pages.
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  loadUpdaterPublicKey,
  verifyMinisignPayload,
  trustedCommentBindsVersion,
} from "./minisign-verify.mjs";
import { verifyReleaseSums } from "./release-sums.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const directoryArg = args.find((arg) => !arg.startsWith("--")) || "cloudflare-web/sites/main/releases";
const directory = path.resolve(root, directoryArg);
const version = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;
const requirePrimary = args.includes("--require-primary");
const minimumBytes = 2_000_000;
const failures = [];

if (!fs.existsSync(directory) || !fs.statSync(directory).isDirectory()) {
  console.error(`Release directory not found: ${directory}`);
  process.exit(1);
}

const artifacts = [];
const walk = (current) => {
  for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
    const full = path.join(current, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(dmg|exe|msi|deb|rpm|appimage|tar\.gz)$/i.test(entry.name)) artifacts.push(full);
  }
};
walk(directory);

const rows = [];
for (const file of artifacts) {
  const name = path.basename(file);
  const extension = path.extname(name).toLowerCase();
  const isTarGz = name.endsWith(".tar.gz");
  const size = fs.statSync(file).size;
  const descriptor = fs.openSync(file, "r");
  const head = Buffer.alloc(8);
  fs.readSync(descriptor, head, 0, 8, 0);
  let magicOk = true;
  let magic = "";

  if (isTarGz) {
    magic = "gzip";
    magicOk = head[0] === 0x1f && head[1] === 0x8b;
  } else if (extension === ".exe") {
    magic = "MZ";
    magicOk = head[0] === 0x4d && head[1] === 0x5a;
  } else if (extension === ".deb") {
    magic = "!<arch>";
    magicOk = head.toString("ascii", 0, 7) === "!<arch>";
  } else if (extension === ".appimage") {
    magic = "ELF";
    magicOk = head[0] === 0x7f && head[1] === 0x45 && head[2] === 0x4c && head[3] === 0x46;
  } else if (extension === ".msi") {
    magic = "OLE";
    magicOk =
      head[0] === 0xd0 && head[1] === 0xcf && head[2] === 0x11 && head[3] === 0xe0 &&
      head[4] === 0xa1 && head[5] === 0xb1 && head[6] === 0x1a && head[7] === 0xe1;
  } else if (extension === ".rpm") {
    magic = "RPM";
    magicOk = head[0] === 0xed && head[1] === 0xab && head[2] === 0xee && head[3] === 0xdb;
  } else if (extension === ".dmg") {
    magic = "koly trailer";
    const tailLength = Math.min(512, size);
    const tail = Buffer.alloc(tailLength);
    fs.readSync(descriptor, tail, 0, tailLength, Math.max(0, size - tailLength));
    magicOk = tail.includes(Buffer.from("koly"));
  }
  fs.closeSync(descriptor);

  const sizeOk = size >= minimumBytes;
  if (!sizeOk) failures.push(`${name}: ${size} bytes is below the ${minimumBytes} byte minimum`);
  if (!magicOk) failures.push(`${name}: missing ${magic} magic bytes`);
  rows.push({ name, size, magic, sizeOk, magicOk });
}

if (artifacts.length === 0) failures.push(`No installer artifacts found in ${path.relative(root, directory)}`);

// Anti-stale-binary guards. A renamed older installer is byte-identical to the
// original, so identical SHA-256 across differently-versioned filenames is a
// hard failure — this is what caused the v1.8.7→"v1.8.8" Windows update loop.
const hashToNames = new Map();
for (const file of artifacts) {
  const name = path.basename(file);
  // Only versioned filenames participate: unversioned aliases may legitimately
  // mirror the current release and carry no version to contradict.
  if (!/\d+\.\d+\.\d+/.test(name)) continue;
  const hash = crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
  const list = hashToNames.get(hash) ?? [];
  list.push(name);
  hashToNames.set(hash, list);
}
for (const names of hashToNames.values()) {
  const distinctVersions = new Set(names.map((n) => n.match(/\d+\.\d+\.\d+/)[0]));
  if (names.length > 1 && distinctVersions.size > 1) {
    failures.push(
      `Duplicate installer payload: ${names.join(", ")} are byte-identical — ` +
        `a stale binary was renamed to a new version`
    );
  }
}

// Embedded version metadata for current-version NSIS/MSI installers.
for (const file of artifacts) {
  const name = path.basename(file);
  const fileVersion = name.match(/(\d+\.\d+\.\d+)/)?.[1];
  if (fileVersion !== version) continue;
  const lower = name.toLowerCase();
  const buf = fs.readFileSync(file);
  const embedded = lower.endsWith(".exe")
    ? buf.includes(Buffer.from(version, "utf16le"))
    : lower.endsWith(".msi")
      ? buf.includes(Buffer.from(version, "ascii"))
      : true;
  if (!embedded) {
    failures.push(`${name}: embedded version metadata does not match v${version} (renamed stale build?)`);
  }
}

// Cryptographic signature gate. A `.sig` that merely parses proves nothing about the bytes next
// to it: this is where a payload regenerated after signing is caught before it is published.
const signatureWarnings = [];
const updaterPublicKey = loadUpdaterPublicKey();
for (const file of artifacts) {
  const name = path.basename(file);
  const sigPath = `${file}.sig`;
  const fileVersion = name.match(/(\d+\.\d+\.\d+)/)?.[1];
  const isCurrent = fileVersion === version;
  if (!fs.existsSync(sigPath)) {
    if (isCurrent) {
      failures.push(`${name}: missing signature ${name}.sig (v${version} artifacts must be signed)`);
    }
    continue;
  }
  const checked = verifyMinisignPayload(file, sigPath, updaterPublicKey);
  if (!checked.ok) {
    const message = `${name}: signature does not cover the published payload (${checked.error})`;
    if (isCurrent) failures.push(message);
    else signatureWarnings.push(message);
    continue;
  }
  if (isCurrent && !trustedCommentBindsVersion(checked.trustedComment, version)) {
    failures.push(`${name}: signature trusted comment does not bind v${version}`);
  }
}
for (const warning of signatureWarnings) {
  console.warn(`WARN historical artifact: ${warning}`);
}

// The checksum manifest must describe the exact staged directory in both directions: no stale
// hash entries and no newly copied installer that never made it into SHA256SUMS.txt.
for (const failure of verifyReleaseSums(directory)) failures.push(failure);

if (requirePrimary) {
  // Require a complete primary set only for the platforms the signed feed actually advertises.
  // A macOS-only staged release is valid; advertising Windows/Linux without their installers is
  // not. When no feed exists (CI before staging), fall back to the full multi-platform set.
  const FULL_REQUIRED = [
    `LunarQuest_${version}_aarch64.dmg`,
    `LunarQuest_${version}_x64.dmg`,
    `LunarQuest_${version}_aarch64.app.tar.gz`,
    `LunarQuest_${version}_x64.app.tar.gz`,
    `LunarQuest_${version}_x64-setup.exe`,
    `LunarQuest_${version}_amd64.deb`,
  ];
  let required = FULL_REQUIRED;
  const feedPath = path.join(directory, "latest.json");
  const pendingPath = path.join(root, ".release", "pending-manifest.json");
  let feed = null;
  if (fs.existsSync(feedPath)) {
    try {
      const candidate = JSON.parse(fs.readFileSync(feedPath, "utf8"));
      if (String(candidate.version) === version) feed = candidate;
    } catch (error) {
      failures.push(`latest.json is not readable JSON: ${error.message}`);
    }
  }
  if (!feed && fs.existsSync(pendingPath)) {
    try {
      const candidate = JSON.parse(fs.readFileSync(pendingPath, "utf8"));
      if (String(candidate.version) === version) feed = candidate;
    } catch (error) {
      failures.push(`pending manifest is not readable JSON: ${error.message}`);
    }
  }
  if (feed) {
    try {
      const targets = Object.keys(feed.platforms || {});
      if (targets.length > 0) {
        const perPlatform = {
          "darwin-aarch64": [`LunarQuest_${version}_aarch64.dmg`, `LunarQuest_${version}_aarch64.app.tar.gz`],
          "darwin-x86_64": [`LunarQuest_${version}_x64.dmg`, `LunarQuest_${version}_x64.app.tar.gz`],
          "windows-x86_64": [`LunarQuest_${version}_x64-setup.exe`, `LunarQuest_${version}_x64.app.tar.gz`],
          "linux-x86_64": [`LunarQuest_${version}_amd64.deb`, `LunarQuest-${version}-1.x86_64.rpm`],
        };
        required = targets.flatMap((target) => perPlatform[target] || []);
        if (required.length === 0) {
          failures.push(`Feed advertises no recognised platform target: ${targets.join(", ")}`);
        }
      }
    } catch (error) {
      failures.push(`latest.json is not readable JSON: ${error.message}`);
    }
  }
  for (const name of required) {
    if (!artifacts.some((file) => path.basename(file) === name)) {
      failures.push(`Missing required installer: ${name}`);
    }
  }
  const manifestPath = path.join(directory, "SHA256SUMS.txt");
  if (!fs.existsSync(manifestPath)) {
    failures.push("Missing SHA256SUMS.txt");
  } else {
    const manifest = fs.readFileSync(manifestPath, "utf8");
    for (const name of required) {
      if (!manifest.includes(name)) failures.push(`SHA256SUMS.txt does not list ${name}`);
    }
  }
}

for (const row of rows) {
  console.log(
   `${row.sizeOk && row.magicOk ? "OK  " : "FAIL"} ${row.name.padEnd(44)} ${String(row.size).padStart(10)} bytes  ${row.magic}`
  );
}

if (failures.length > 0) {
  console.error("\nRelease asset verification failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`\nVerified ${rows.length} release artifact(s) for v${version}.`);
