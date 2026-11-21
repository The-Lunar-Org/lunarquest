#!/usr/bin/env node
/**
 * Remote Windows Build & Deploy Automation for LunarQuest.
 * Connects to the active Windows builder via Tailscale SSH, pulls latest main,
 * builds the Windows installer bundles (NSIS setup.exe & MSI), copies them back,
 * and stages them for release.
 */
import { execFileSync, execSync } from "child_process";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { writeReleaseSums } from "./release-sums.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const version = pkg.version;
// The version is interpolated into remote shell commands and scp source paths.
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  console.error(`Refusing to build a remote release with a non-SemVer version: ${version}`);
  process.exit(1);
}

const TARGET_HOSTS = ["100.100.177.34", "100.103.20.90", "100.99.21.38"];
const USER = "thera";
const REMOTE_PATH = "C:\\Users\\thera\\Projects\\lunarquest";

function findActiveHost() {
  for (const host of TARGET_HOSTS) {
    try {
      execSync(`ssh -o ConnectTimeout=3 -o BatchMode=yes ${USER}@${host} "echo OK"`, { stdio: "ignore" });
      return host;
    } catch {
      // Host unreachable or sshd not responding
    }
  }
  return null;
}

const activeHost = findActiveHost();
if (!activeHost) {
  console.error("No reachable Windows SSH host found among:", TARGET_HOSTS);
  console.error("Please verify that OpenSSH Server ('sshd') is running on the Windows machine.");
  process.exit(1);
}

console.log(`Connected to Windows builder at ${USER}@${activeHost}!`);
console.log(`Updating repository and building LunarQuest v${version}...`);

const remoteCmd = `powershell -NoProfile -Command "cd '${REMOTE_PATH}'; $env:RUSTFLAGS='--remap-path-prefix=' + $env:USERPROFILE + '=C:/build/project ' + $env:RUSTFLAGS; git fetch origin; git checkout main; git reset --hard origin/main; pnpm tauri build --no-sign"`;
execFileSync("ssh", ["-o", "BatchMode=yes", `${USER}@${activeHost}`, remoteCmd], { stdio: "inherit" });

const nsisRemote = `C:/Users/thera/Projects/lunarquest/src-tauri/target/release/bundle/nsis/LunarQuest_${version}_x64-setup.exe`;
const msiRemote = `C:/Users/thera/Projects/lunarquest/src-tauri/target/release/bundle/msi/LunarQuest_${version}_x64_en-US.msi`;
const targetDir = path.join(root, "cloudflare-web", "sites", "main", "releases");

console.log("Copying Windows installer artifacts back to local release staging...");
execSync(`scp ${USER}@${activeHost}:"${nsisRemote}" "${targetDir}/"`, { stdio: "inherit" });
execSync(`scp ${USER}@${activeHost}:"${msiRemote}" "${targetDir}/"`, { stdio: "inherit" });

// Rebuild the staged checksum manifest immediately, including the freshly copied Windows
// artifacts, so a later unrelated staging run can never publish stale macOS-only sums.
const checksumLines = writeReleaseSums(targetDir);
console.log(`Updated SHA256SUMS.txt (${checksumLines.length} staged artifacts).`);

console.log(`Successfully transferred Windows release installers for v${version}`);
