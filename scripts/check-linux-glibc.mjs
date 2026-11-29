#!/usr/bin/env node
/**
 * Linux glibc floor check.
 *
 * A Tauri binary links against the glibc of the machine that built it, so a package built
 * on Ubuntu 24.04 refuses to start on Ubuntu 22.04, Debian 12, RHEL 9, or any older LTS.
 * The release rule is to build on the oldest supported base and verify the floor before
 * anything is published.
 *
 *   node scripts/check-linux-glibc.mjs                     # newest staged .deb, max 2.35
 *   node scripts/check-linux-glibc.mjs --max=2.31
 *   node scripts/check-linux-glibc.mjs --file=path/to.deb --verbose
 *
 * Exits 1 when the binary requires a newer glibc than allowed, or when the .deb cannot be
 * read. A missing .deb is a skip (other gate checks already require the Linux artifacts).
 */
import fs from "fs";
import path from "path";
import zlib from "zlib";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const releasesDir = path.join(root, "cloudflare-web", "sites", "main", "releases");

const args = process.argv.slice(2);
const option = (name) => {
  const match = args.find((arg) => arg.startsWith(`--${name}=`));
  return match ? match.slice(name.length + 3) : null;
};
const verbose = args.includes("--verbose");
const max = (option("max") || "2.35").trim();
if (!/^\d+\.\d+(\.\d+)?$/.test(max)) {
  console.error(`check-linux-glibc: --max must look like 2.35, got "${max}"`);
  process.exit(1);
}

function semverCompare(a, b) {
  const left = a.split(".").map(Number);
  const right = b.split(".").map(Number);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const delta = (left[index] || 0) - (right[index] || 0);
    if (delta !== 0) return delta;
  }
  return 0;
}

/** Read a single member out of a Debian `ar` archive. */
function arMember(buffer, predicate) {
  if (buffer.subarray(0, 8).toString("latin1") !== "!<arch>\n") {
    throw new Error("not an ar archive");
  }
  let offset = 8;
  while (offset + 60 <= buffer.length) {
    const header = buffer.subarray(offset, offset + 60).toString("latin1");
    const name = header.slice(0, 16).trim().replace(/\/$/, "");
    const size = Number.parseInt(header.slice(48, 58).trim(), 10);
    if (!Number.isFinite(size) || size < 0) throw new Error(`bad ar member size for ${name}`);
    const start = offset + 60;
    if (predicate(name)) return buffer.subarray(start, start + size);
    offset = start + size + (size % 2);
  }
  return null;
}

/** Walk a ustar archive and return the first matching file. */
function tarFile(buffer, predicate) {
  let offset = 0;
  let pendingLongName = null;
  while (offset + 512 <= buffer.length) {
    const header = buffer.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;
    const rawName = header.subarray(0, 100).toString("utf8").replace(/\0.*$/, "");
    const prefix = header.subarray(345, 500).toString("utf8").replace(/\0.*$/, "");
    const size = Number.parseInt(header.subarray(124, 136).toString("utf8").replace(/\0.*$/, "").trim(), 8) || 0;
    const type = String.fromCharCode(header[156] || 48);
    const name = pendingLongName || (prefix ? `${prefix}/${rawName}` : rawName);
    const dataStart = offset + 512;
    const data = buffer.subarray(dataStart, dataStart + size);

    if (type === "L") pendingLongName = data.toString("utf8").replace(/\0.*$/, "");
    else pendingLongName = null;

    if (type !== "L" && predicate(name, type)) return { name, data };
    offset = dataStart + Math.ceil(size / 512) * 512;
  }
  return null;
}

function decompressTar(name, data) {
  if (name.endsWith(".gz")) return zlib.gunzipSync(data);
  if (name.endsWith(".xz")) throw new Error("xz-compressed data.tar is not supported; rebuild with gzip");
  if (name.endsWith(".zst")) throw new Error("zstd-compressed data.tar is not supported; rebuild with gzip");
  return data;
}

/** Highest GLIBC_2.x symbol version referenced by an ELF binary. */
function glibcFloor(data) {
  const text = data.toString("latin1");
  let highest = null;
  for (const match of text.matchAll(/GLIBC_(\d+)\.(\d+)(?:\.(\d+))?/g)) {
    const value = `${match[1]}.${match[2]}${match[3] ? `.${match[3]}` : ""}`;
    if (!highest || semverCompare(value, highest) > 0) highest = value;
  }
  return highest;
}

function findDeb() {
  const explicit = option("file");
  if (explicit) return path.resolve(explicit);
  if (!fs.existsSync(releasesDir)) return null;
  const version = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;
  const exact = path.join(releasesDir, `LunarQuest_${version}_amd64.deb`);
  if (fs.existsSync(exact)) return exact;
  const candidates = fs
    .readdirSync(releasesDir)
    .filter((name) => /^LunarQuest_.+_amd64\.deb$/.test(name))
    .map((name) => ({ name, mtime: fs.statSync(path.join(releasesDir, name)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  return candidates.length ? path.join(releasesDir, candidates[0].name) : null;
}

const deb = findDeb();
if (!deb || !fs.existsSync(deb)) {
  console.log("check-linux-glibc: no staged .deb found; skipped.");
  process.exit(0);
}

let archive;
try {
  archive = fs.readFileSync(deb);
} catch (error) {
  console.error(`check-linux-glibc: cannot read ${deb}: ${error.message}`);
  process.exit(1);
}

let dataTar;
try {
  const member = arMember(archive, (name) => name.startsWith("data.tar"));
  if (!member) throw new Error("data.tar member not found");
  dataTar = decompressTar("data.tar.gz", member);
} catch (error) {
  console.error(`check-linux-glibc: cannot unpack ${path.basename(deb)}: ${error.message}`);
  process.exit(1);
}

const binaries = [];
try {
  const main = tarFile(
    dataTar,
    (name, type) => type !== "5" && name.replace(/^\.\//, "") === "usr/bin/lunarquest"
  );
  if (main) binaries.push({ name: main.name, bytes: main.data });
  // Bundled runners are separate executables and can carry their own floor.
  let offset = 0;
  while (offset + 512 <= dataTar.length && binaries.length < 8) {
    const header = dataTar.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;
    const name = header.subarray(0, 100).toString("utf8").replace(/\0.*$/, "");
    const size = Number.parseInt(header.subarray(124, 136).toString("utf8").replace(/\0.*$/, "").trim(), 8) || 0;
    const type = String.fromCharCode(header[156] || 48);
    const data = dataTar.subarray(offset + 512, offset + 512 + size);
    if (type !== "5" && /runner[^/]*$/.test(name) && glibcFloor(data)) {
      binaries.push({ name, bytes: data });
    }
    offset += 512 + Math.ceil(size / 512) * 512;
  }
} catch (error) {
  console.error(`check-linux-glibc: cannot scan ${path.basename(deb)}: ${error.message}`);
  process.exit(1);
}

if (binaries.length === 0) {
  console.error(`check-linux-glibc: no ELF binaries found in ${path.basename(deb)}`);
  process.exit(1);
}

let worst = { name: null, floor: null };
for (const binary of binaries) {
  const floor = glibcFloor(binary.bytes);
  if (verbose) console.log(`  ${binary.name}: ${floor ? `GLIBC_${floor}` : "static / no glibc symbols"}`);
  if (floor && (!worst.floor || semverCompare(floor, worst.floor) > 0)) {
    worst = { name: binary.name, floor };
  }
}

if (!worst.floor) {
  console.log(`check-linux-glibc: ${path.basename(deb)} is statically linked; no glibc floor.`);
  process.exit(0);
}

if (semverCompare(worst.floor, max) > 0) {
  console.error(
    `check-linux-glibc: ${path.basename(deb)} requires GLIBC_${worst.floor} ` +
      `(${path.basename(worst.name)}), above the ${max} ceiling.`
  );
  console.error(
    "Rebuild the Linux bundles on the oldest supported base (Ubuntu 22.04) so the package " +
      "starts on Ubuntu 22.04, Debian 12, and RHEL 9."
  );
  process.exit(1);
}

console.log(
  `check-linux-glibc: GLIBC_${worst.floor} floor is within the ${max} ceiling (${path.basename(deb)}).`
);
