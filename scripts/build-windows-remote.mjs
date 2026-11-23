#!/usr/bin/env node
/**
 * Remote Windows build for LunarQuest.
 *
 * Connects to the active Windows builder over Tailscale SSH, pulls the current main branch,
 * builds the NSIS + WiX MSI bundles, optionally Authenticode-signs the runner, the main
 * executable, and both installers, then copies the installers into the local release staging
 * directory.
 *
 * Signing is opt-in and entirely environment-driven on the builder:
 *   LQ_SIGN_THUMBPRINT / LQ_SIGN_SUBJECT / LQ_SIGN_PFX (+ password)
 *   LQ_TRUSTED_SIGNING_ENDPOINT + LQ_TRUSTED_SIGNING_ACCOUNT + LQ_TRUSTED_SIGNING_PROFILE
 *   LQ_SIGN_TIMESTAMP, LQ_SIGNTOOL, LQ_SIGN_COMMAND
 * See scripts/sign-windows.ps1. No certificate or secret is stored in the repository.
 */
import { execFileSync, execSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";
import { writeReleaseSums } from "./release-sums.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const version = pkg.version;
// The version is interpolated into file names and remote PowerShell literals.
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  console.error(`Refusing to build a remote release with a non-SemVer version: ${version}`);
  process.exit(1);
}

// Newest Tailscale address first, then the older registrations as fallbacks.
const TARGET_HOSTS = ["100.70.0.24", "100.100.177.34", "100.103.20.90", "100.99.21.38"];
const USER = "thera";
const REMOTE_PATH = "C:\\Project\\lunarquest";
const REMOTE_SCRIPT = "C:/Users/thera/lq-build-release.ps1";
const REMOTE_SRC = "C:/Users/thera/lq-src-windows.tar.gz";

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

console.log(`Connected to Windows builder at ${USER}@${activeHost}`);
console.log(`Building LunarQuest v${version} (NSIS + MSI)...`);

// Upload a real .ps1 instead of trying to quote a multi-line script through cmd.exe. The file is
// deterministic (no secrets) and keeps the version interpolation in one place.
const buildScript = `$ErrorActionPreference = "Stop"
Set-Location '${REMOTE_PATH}'
$env:RUSTFLAGS = "--remap-path-prefix=$env:USERPROFILE=C:/build/project $env:RUSTFLAGS"

tar -xzf '${REMOTE_SRC}' -C '${REMOTE_PATH}'
if ($LASTEXITCODE -ne 0) { exit 40 }

pnpm install --frozen-lockfile
if ($LASTEXITCODE -ne 0) { exit 41 }

$signing = [bool]$env:LQ_SIGN_THUMBPRINT -or [bool]$env:LQ_SIGN_SUBJECT -or [bool]$env:LQ_SIGN_PFX -or [bool]$env:LQ_SIGN_COMMAND -or [bool]$env:LQ_TRUSTED_SIGNING_ENDPOINT

if ($signing) {
  Write-Output "[builder] signing the embedded runner before linking"
  & powershell -NoProfile -ExecutionPolicy RemoteSigned -File scripts/sign-windows.ps1 src-tauri/resources/lunarquest-runner-windows.exe
  if ($LASTEXITCODE -ne 0) { exit 43 }
  Write-Output "[builder] compile bundle input with Authenticode signCommand"
  pnpm tauri build --no-bundle --config src-tauri/tauri.signing.conf.json
} else {
  Write-Output "[builder] compile bundle input (unsigned; set LQ_SIGN_* to enable Authenticode)"
  pnpm tauri build --no-bundle --no-sign
}
if ($LASTEXITCODE -ne 0) { exit 44 }

# tauri-build omits OriginalFilename; patch the executable before packaging and signing.
$env:LQ_APP_VERSION = "${version}"
& powershell -NoProfile -ExecutionPolicy RemoteSigned -File scripts/patch-windows-metadata.ps1 src-tauri/target/release/lunarquest.exe src-tauri/target/release/LunarQuest.exe
if ($LASTEXITCODE -ne 0) { exit 48 }

if ($signing) {
  pnpm tauri bundle --bundles nsis --bundles msi --config src-tauri/tauri.signing.conf.json
} else {
  pnpm tauri bundle --bundles nsis --bundles msi --config src-tauri/tauri.unsigned.conf.json
}
if ($LASTEXITCODE -ne 0) { exit 44 }

if ($signing) {
  $targets = @(
    "src-tauri/target/release/LunarQuest.exe",
    "src-tauri/target/release/lunarquest.exe",
    "src-tauri/target/release/bundle/nsis/LunarQuest_${version}_x64-setup.exe",
    "src-tauri/target/release/bundle/msi/LunarQuest_${version}_x64_en-US.msi"
  ) | Where-Object { Test-Path -LiteralPath $_ }
  if ($targets.Count -gt 0) {
    & powershell -NoProfile -ExecutionPolicy RemoteSigned -File scripts/sign-windows.ps1 $targets
    if ($LASTEXITCODE -ne 0) { exit 45 }
  }
}

Write-Output "LQ_BUILD_OK"
exit 0
`;

const localScript = path.join(os.tmpdir(), `lq-build-release-${process.pid}.ps1`);
const localTar = path.join(os.tmpdir(), `lq-src-release-${process.pid}.tar.gz`);
fs.writeFileSync(localScript, buildScript.replace(/\r?\n/g, "\r\n"), "utf8");

try {
  console.log("Archiving current repository HEAD...");
  execFileSync("git", ["archive", "--format=tar.gz", "-o", localTar, "HEAD"], { cwd: root });
  console.log("Uploading source archive and build script to Windows builder...");
  execFileSync("scp", ["-o", "BatchMode=yes", localTar, `${USER}@${activeHost}:${REMOTE_SRC}`], {
    stdio: "inherit",
  });
  execFileSync("scp", ["-o", "BatchMode=yes", localScript, `${USER}@${activeHost}:${REMOTE_SCRIPT}`], {
    stdio: "inherit",
  });
  execFileSync(
    "ssh",
    [
      "-o",
      "BatchMode=yes",
      `${USER}@${activeHost}`,
      `powershell -NoProfile -ExecutionPolicy RemoteSigned -File ${REMOTE_SCRIPT}`,
    ],
    { stdio: "inherit" }
  );
} finally {
  fs.rmSync(localScript, { force: true });
  fs.rmSync(localTar, { force: true });
}

const nsisRemote = `${REMOTE_PATH.replaceAll("\\", "/")}/src-tauri/target/release/bundle/nsis/LunarQuest_${version}_x64-setup.exe`;
const msiRemote = `${REMOTE_PATH.replaceAll("\\", "/")}/src-tauri/target/release/bundle/msi/LunarQuest_${version}_x64_en-US.msi`;
const targetDir = path.join(root, "cloudflare-web", "sites", "main", "releases");
fs.mkdirSync(targetDir, { recursive: true });

console.log("Copying Windows installer artifacts back to local release staging...");
execFileSync("scp", ["-o", "BatchMode=yes", `${USER}@${activeHost}:${nsisRemote}`, targetDir], {
  stdio: "inherit",
});
execFileSync("scp", ["-o", "BatchMode=yes", `${USER}@${activeHost}:${msiRemote}`, targetDir], {
  stdio: "inherit",
});

// Rebuild the staged checksum manifest immediately, including the freshly copied Windows
// artifacts, so a later unrelated staging run can never publish stale macOS-only sums.
const checksumLines = writeReleaseSums(targetDir);
console.log(`Updated SHA256SUMS.txt (${checksumLines.length} staged artifacts).`);
console.log(`Successfully transferred Windows release installers for v${version}`);
