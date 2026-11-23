#!/usr/bin/env node
/**
 * Remote Linux (and optional Windows) release build over the Windows OpenSSH host.
 *
 *   node scripts/build-linux-remote.mjs            # Linux .deb / .rpm via WSL
 *   node scripts/build-linux-remote.mjs --windows  # also rebuild NSIS .exe + .msi natively
 *   LQ_BUILD_HOST=user@host node scripts/build-linux-remote.mjs
 *
 * Why: Tauri cannot produce Linux bundles from macOS, so the Linux installers are
 * built inside WSL on the Windows OpenSSH build host and pulled back into
 * dist-release/ with magic-byte verification and SHA-256 checksums.
 *
 * The source tarball is taken from `git archive HEAD` — never from a dirty working
 * tree — so every artifact provably corresponds to the release commit.
 */
import { execFileSync, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeReleaseSums } from "./release-sums.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HOST = process.env.LQ_BUILD_HOST || "thera@100.70.0.24";
const WSL_DISTRO = process.env.LQ_WSL_DISTRO || "";
const WIN_HOME = process.env.LQ_WIN_HOME || "C:/Users/thera";
const WIN_HOME_WSL = process.env.LQ_WIN_HOME_WSL || `/mnt/c/Users/thera`;
const buildWindows = process.argv.includes("--windows");
const keepRemote = process.argv.includes("--keep-remote");
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "lq-remote-build-"));

const log = (msg) => console.log(`\n[build-remote] ${msg}`);
const die = (msg) => {
  console.error(`\n[build-remote] FAILED: ${msg}`);
  process.exit(1);
};

/** Reject values that will be interpolated into a remote shell command. */
function assertShellSafe(value, label) {
  if (!value || /[;&|$`"'(){}\[\]<>\n\r\\]/.test(value)) {
    die(`${label} contains unsupported shell characters: ${JSON.stringify(value)}`);
  }
}

assertShellSafe(HOST, "LQ_BUILD_HOST");
assertShellSafe(WIN_HOME, "LQ_WIN_HOME");
assertShellSafe(WIN_HOME_WSL, "LQ_WIN_HOME_WSL");

function run(cmd, args, opts = {}) {
  const result = spawnSync(cmd, args, {
    stdio: opts.capture ? ["ignore", "pipe", "pipe"] : "inherit",
    cwd: opts.cwd ?? root,
    encoding: opts.capture ? "utf8" : undefined,
    timeout: opts.timeout ?? 15 * 60 * 1000,
  });
  if (result.error) die(`${cmd} failed to start: ${result.error.message}`);
  if (opts.allowFailure) return result;
  if (result.status !== 0) {
    const detail = opts.capture ? `${result.stdout}\n${result.stderr}` : "";
    die(`${cmd} exited ${result.status}${detail ? `\n${detail}` : ""}`);
  }
  return result;
}

const ssh = (remoteCommand, opts = {}) =>
  run(
    "ssh",
    [
      "-o",
      "BatchMode=yes",
      "-o",
      "ConnectTimeout=12",
      "-o",
      "StrictHostKeyChecking=accept-new",
      HOST,
      remoteCommand,
    ],
    opts
  );

// 1. Preflight — source tarball must come from a clean HEAD
log("Preflight: verifying repository state");
const head = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
const headSubject = execFileSync("git", ["log", "-1", "--pretty=%s"], { cwd: root, encoding: "utf8" }).trim();
const dirty = execFileSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" }).trim();
if (dirty) {
  console.warn(
   `[build-remote] WARNING: working tree is dirty; artifacts will be built from HEAD ${head} only.\n` +
      dirty
        .split("\n")
        .slice(0, 10)
        .map((line) => `    ${line}`)
        .join("\n")
  );
}
const version = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;
log(`Building LunarQuest v${version} from ${head} — "${headSubject}"`);

const tarball = path.join(scratch, `lunarquest-${head}.tar.gz`);
run("git", ["archive", "--format=tar.gz", `--prefix=lunarquest/`, "-o", tarball, "HEAD"]);
log(`Source archive: ${tarball} (${(fs.statSync(tarball).size / 1024 / 1024).toFixed(1)} MB)`);

// 2. Reachability
log(`Probing ${HOST}`);
const probe = ssh("echo LQ_SSH_OK", { capture: true, allowFailure: true });
if (probe.status !== 0 || !probe.stdout.includes("LQ_SSH_OK")) {
  die(
    `Windows OpenSSH host ${HOST} is unreachable or key auth is not installed.\n` +
      `  Install ~/.ssh/id_ed25519.pub for this user on the server, then retry.\n` +
      `  Details: ${(probe.stderr || probe.stdout || "").trim()}`
  );
}

const wslProbe = ssh("wsl -l -q", { capture: true, allowFailure: true });
if (wslProbe.status !== 0 || !wslProbe.stdout.trim()) {
  die(`WSL is not available on ${HOST}. Install a WSL distro or pass --windows only with LQ_WSL_DISTRO.`);
}
const distros = wslProbe.stdout
  .replace(/\0/g, "")
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter(Boolean);
const distro = WSL_DISTRO || distros[0];
assertShellSafe(distro, "WSL distro");
log(`WSL distro: ${distro}`);

// 3. Upload the release source to the Windows host
const remoteTarWin = `${WIN_HOME}/lq-src-${head}.tar.gz`;
const remoteTarWsl = `${WIN_HOME_WSL}/lq-src-${head}.tar.gz`;
log(`Uploading source archive to ${HOST}:${remoteTarWin}`);
run("scp", ["-o", "BatchMode=yes", "-o", "ConnectTimeout=12", tarball, `${HOST}:${remoteTarWin}`]);

// 4. Remote build scripts (base64 keeps quoting safe through cmd.exe)
const linuxBuildScript = `#!/usr/bin/env bash
set -euo pipefail
export PATH="$HOME/.cargo/bin:$HOME/.local/share/pnpm:$HOME/.npm-global/bin:$PATH"
# Never compile the builder's personal home path into release artifacts.
export RUSTFLAGS="--remap-path-prefix=$HOME=/build/project \${RUSTFLAGS:-}"

echo "[remote] distro: $(. /etc/os-release 2>/dev/null && echo "$PRETTY_NAME" || echo unknown)"
echo "[remote] extracting source"
rm -rf /tmp/lq-build && mkdir -p /tmp/lq-build
tar xzf "${remoteTarWsl}" -C /tmp/lq-build
cd /tmp/lq-build/lunarquest

missing=0
for tool in node pnpm cargo; do
  if ! command -v "$tool" >/dev/null 2>&1; then echo "[remote] missing tool: $tool"; missing=1; fi
done
if [ "$missing" -ne 0 ]; then
  echo "[remote] Installing toolchain prerequisites (node via nvm is recommended; installing pnpm only if node exists)."
  if command -v node >/dev/null 2>&1 && ! command -v pnpm >/dev/null 2>&1; then
    corepack enable >/dev/null 2>&1 || npm install -g pnpm@9
  fi
fi
for tool in node pnpm cargo; do
  command -v "$tool" >/dev/null 2>&1 || { echo "[remote] REQUIRED: $tool is not installed in WSL"; exit 42; }
done

echo "[remote] pnpm install"
pnpm install --frozen-lockfile

echo "[remote] tauri linux bundles (deb, rpm)"
# Updater signature artifacts need the private key, which stays on the release
# machine; the Linux manifests reference the installers directly.
# The AppImage is intentionally not built: it bundles WebKitGTK (~84 MB) and the
# download page only offers .deb / .rpm, so shipping it would break the site's
# "< 10 MB installer" promise.
printf '{"bundle":{"createUpdaterArtifacts":false}}' > /tmp/lq-bundle.json
pnpm exec tauri build --config /tmp/lq-bundle.json --bundles deb,rpm

echo "[remote] staging artifacts"
rm -rf /tmp/lq-linux-out && mkdir -p /tmp/lq-linux-out
cp -R src-tauri/target/release/bundle/deb/*.deb /tmp/lq-linux-out/ 2>/dev/null || true
cp -R src-tauri/target/release/bundle/rpm/*.rpm /tmp/lq-linux-out/ 2>/dev/null || true
ls -la /tmp/lq-linux-out
tar czf ${remoteTarWsl.replace(/lq-src-[^/]*$/, "lq-linux-out.tgz")} -C /tmp/lq-linux-out .
echo "[remote] linux build complete"
`;

const windowsBuildScript = `@echo off
setlocal
echo [remote] native Windows bundle build
set "RUSTFLAGS=--remap-path-prefix=%USERPROFILE%=C:/build/project %RUSTFLAGS%"
if not exist "%TEMP%\\lq-win" mkdir "%TEMP%\\lq-win"
tar -xzf "%USERPROFILE%\\lq-src-${head}.tar.gz" -C "%TEMP%\\lq-win"
cd /d "%TEMP%\\lq-win\\lunarquest"
call pnpm install --frozen-lockfile || exit /b 42
set "SIGNING="
if defined LQ_SIGN_THUMBPRINT set "SIGNING=1"
if defined LQ_SIGN_SUBJECT set "SIGNING=1"
if defined LQ_SIGN_PFX set "SIGNING=1"
if defined LQ_SIGN_COMMAND set "SIGNING=1"
if defined LQ_TRUSTED_SIGNING_ENDPOINT set "SIGNING=1"
if defined SIGNING (
  echo [remote] signing runner resource before bundling
  call powershell -NoProfile -ExecutionPolicy RemoteSigned -File scripts\\sign-windows.ps1 src-tauri\\resources\\lunarquest-runner-windows.exe || exit /b 46
  call pnpm exec tauri build --config src-tauri\\tauri.signing.conf.json --no-bundle || exit /b 43
) else (
  > "%TEMP%\\lq-bundle.json" echo {"bundle":{"createUpdaterArtifacts":false}}
  call pnpm exec tauri build --config "%TEMP%\\lq-bundle.json" --no-bundle || exit /b 43
)
set "LQ_APP_VERSION=${version}"
call powershell -NoProfile -ExecutionPolicy RemoteSigned -File scripts\\patch-windows-metadata.ps1 "src-tauri\\target\\release\\lunarquest.exe" "src-tauri\\target\\release\\LunarQuest.exe" || exit /b 48
if defined SIGNING (
  call pnpm exec tauri bundle --bundles nsis,msi --config src-tauri\\tauri.signing.conf.json || exit /b 43
) else (
  call pnpm exec tauri bundle --bundles nsis,msi --config "%TEMP%\\lq-bundle.json" || exit /b 43
)
if defined SIGNING (
  echo [remote] signing installers
  call powershell -NoProfile -ExecutionPolicy RemoteSigned -File scripts\\sign-windows.ps1 "src-tauri\\target\\release\\bundle\\nsis\\LunarQuest_${version}_x64-setup.exe" "src-tauri\\target\\release\\bundle\\msi\\LunarQuest_${version}_x64_en-US.msi" || exit /b 47
)
copy /Y "src-tauri\\target\\release\\bundle\\nsis\\*.exe" "%USERPROFILE%\\" || exit /b 44
copy /Y "src-tauri\\target\\release\\bundle\\msi\\*.msi" "%USERPROFILE%\\" || exit /b 45
echo [remote] windows build complete
`;

const toBase64 = (text) => Buffer.from(text, "utf8").toString("base64");
const writeRemoteScript = (remotePathWin, remotePathWsl, content) => {
  const b64 = toBase64(content);
  // Write through WSL so line endings and quoting stay intact.
  ssh(`wsl -e bash -lc "printf %s ${b64} | base64 -d > '${remotePathWsl}'"`, { capture: true });
};

// 5. Linux build
log("Running Linux build inside WSL (this compiles the full Tauri app; expect several minutes)");
writeRemoteScript(`${WIN_HOME}/lq-build-linux.sh`, `${WIN_HOME_WSL}/lq-build-linux.sh`, linuxBuildScript);
const linuxRun = ssh(
  `wsl -d ${distro} -e bash -lc "bash '${WIN_HOME_WSL}/lq-build-linux.sh'"`,
  { allowFailure: true, timeout: 45 * 60 * 1000 }
);
if (linuxRun.status !== 0) {
  die(
    `Linux build failed on the remote (exit ${linuxRun.status}).\n` +
      `  Common causes: missing system deps in WSL — install:\n` +
      `    sudo apt update && sudo apt install -y libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev patchelf build-essential curl file\n` +
      `  and Node.js 20+ with pnpm, plus the Rust toolchain (rustup).`
  );
}

log("Downloading Linux artifacts");
const remoteLinuxOutWin = `${WIN_HOME}/lq-linux-out.tgz`;
const localTgz = path.join(scratch, "lq-linux-out.tgz");
run("scp", ["-o", "BatchMode=yes", `${HOST}:${remoteLinuxOutWin}`, localTgz]);
const extractDir = path.join(scratch, "linux-out");
fs.mkdirSync(extractDir, { recursive: true });
run("tar", ["xzf", localTgz, "-C", extractDir]);

const distRelease = path.join(root, "dist-release");
fs.mkdirSync(distRelease, { recursive: true });

const MAGIC = {
  ".deb": (buf) => buf.subarray(0, 8).toString("latin1") === "!<arch>\n",
  ".rpm": (buf) => buf[0] === 0xed && buf[1] === 0xab && buf[2] === 0xee && buf[3] === 0xdb,
  ".appimage": (buf) => buf[0] === 0x7f && buf.subarray(1, 4).toString("latin1") === "ELF",
};

const collected = [];
for (const entry of fs.readdirSync(extractDir, { withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const ext = path.extname(entry.name).toLowerCase();
  const source = path.join(extractDir, entry.name);
  const target = path.join(distRelease, entry.name);
  fs.copyFileSync(source, target);
  const buf = fs.readFileSync(target);
  const check = MAGIC[ext];
  const ok = check ? check(buf) : true;
  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
  collected.push({ name: entry.name, bytes: buf.length, ok, sha256 });
}

if (collected.length === 0) die("No Linux artifacts were produced by the remote build.");
const bad = collected.filter((entry) => !entry.ok);
if (bad.length > 0) die(`Artifact magic-byte verification failed: ${bad.map((b) => b.name).join(", ")}`);

// 6. Optional native Windows rebuild
let windowsCollected = [];
if (buildWindows) {
  log("Running native Windows NSIS/MSI build");
  const winScriptPath = path.join(scratch, "lq-build-windows.cmd");
  fs.writeFileSync(winScriptPath, windowsBuildScript.replace(/\r?\n/g, "\r\n"), "utf8");
  run("scp", ["-o", "BatchMode=yes", winScriptPath, `${HOST}:${WIN_HOME}/lq-build-windows.cmd`]);
  const winRun = ssh(`"${WIN_HOME}/lq-build-windows.cmd"`, { allowFailure: true, timeout: 60 * 60 * 1000 });
  if (winRun.status !== 0) die(`Windows build failed on the remote (exit ${winRun.status}).`);

  for (const [pattern, ext] of [
    [`LunarQuest_${version}_x64-setup.exe`, ".exe"],
    [`LunarQuest_${version}_x64_en-US.msi`, ".msi"],
  ]) {
    const local = path.join(scratch, pattern);
    run("scp", ["-o", "BatchMode=yes", `${HOST}:${WIN_HOME}/${pattern}`, local], { allowFailure: true });
    if (fs.existsSync(local)) {
      const buf = fs.readFileSync(local);
      const isPE = buf[0] === 0x4d && buf[1] === 0x5a;
      const target = path.join(distRelease, pattern);
      fs.copyFileSync(local, target);
      windowsCollected.push({
        name: pattern,
        bytes: buf.length,
        ok: ext === ".exe" ? isPE : true,
        sha256: crypto.createHash("sha256").update(buf).digest("hex"),
      });
    }
  }
}

// 7. Report
const all = [...collected, ...windowsCollected];
console.log("\n[build-remote] Artifacts staged in dist-release/:");
for (const entry of all) {
  console.log(
   `  ${entry.ok ? "OK " : "BAD"}  ${entry.name}  ${(entry.bytes / 1024 / 1024).toFixed(2)} MB  sha256:${entry.sha256}`
  );
}

const checksumLines = writeReleaseSums(distRelease);
const sumsPath = path.join(distRelease, `SHA256SUMS-${version}.txt`);
fs.copyFileSync(path.join(distRelease, "SHA256SUMS.txt"), sumsPath);
console.log(`\n[build-remote] Checksums written to ${path.join(distRelease, "SHA256SUMS.txt")} (${checksumLines.length} artifacts)`);

if (!keepRemote) {
  log("Cleaning remote staging files");
  ssh(`wsl -e bash -lc "rm -rf /tmp/lq-build /tmp/lq-linux-out; true"`, { capture: true, allowFailure: true });
  ssh(
    `powershell -NoProfile -Command "Remove-Item -Force -ErrorAction SilentlyContinue '${
      WIN_HOME.replace(/\//g, "\\")
    }\\lq-src-${head}.tar.gz','${WIN_HOME.replace(/\//g, "\\")}\\lq-linux-out.tgz','${
      WIN_HOME.replace(/\//g, "\\")
    }\\lq-build-linux.sh','${WIN_HOME.replace(/\//g, "\\")}\\lq-build-windows.cmd'"`,
    { capture: true, allowFailure: true }
  );
}

fs.rmSync(scratch, { recursive: true, force: true });
console.log("\n[build-remote] Done.");
