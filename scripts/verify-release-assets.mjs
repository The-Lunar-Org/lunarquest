#!/usr/bin/env node
/**
 * Hard release gate. Every installer must be multi-megabyte and carry the right magic bytes.
 * Refuses to let a binary-less or HTML-masquerading release reach Cloudflare Pages.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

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

if (requirePrimary) {
  const required = [
    `LunarQuest_${version}_aarch64.dmg`,
    `LunarQuest_${version}_x64-setup.exe`,
    `LunarQuest_${version}_aarch64.app.tar.gz`,
  ];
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
