#!/usr/bin/env node
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { releaseEnv } from "./remap-paths.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

const tauriResourcesDir = path.join(rootDir, "src-tauri", "resources");
const distRunnersDir = path.join(rootDir, "dist-runners");

fs.mkdirSync(tauriResourcesDir, { recursive: true });
fs.mkdirSync(distRunnersDir, { recursive: true });

import os from "node:os";

const homeDir = os.homedir();
const defaultCargoBin = path.join(homeDir, ".cargo", "bin");
const rustupBin = path.join(homeDir, ".rustup", "toolchains", "stable-aarch64-apple-darwin", "bin");
const env = releaseEnv(
  {
    ...process.env,
    PATH: `${rustupBin}:${defaultCargoBin}:${process.env.PATH || ""}`,
  },
  rootDir
);

console.log("[LunarQuest] 1/3: Building macOS Game Runner (ARM64)...");
const runnerMacosDir = path.join(rootDir, "runners", "macos");
execSync("cargo build --release", {
  cwd: runnerMacosDir,
  env,
  stdio: "inherit",
});
const macosSrcBin = path.join(runnerMacosDir, "target", "release", "lunarquest-runner-macos");
const macosDstBin = path.join(tauriResourcesDir, "lunarquest-runner-darwin");
const macosDistStandalone = path.join(distRunnersDir, "lunarquest-runner-darwin");

// Ad-hoc sign the macOS runner AFTER strip and BEFORE it is copied/hashed. Apple Silicon
// refuses to run unsigned Mach-O code, and build.rs hashes this exact file, so signing here
// keeps the bundle seal valid and the runtime SHA-256 integrity check exact.
if (process.platform === "darwin") {
  try {
    execSync(`codesign --force --sign - "${macosSrcBin}"`, { stdio: "inherit" });
    execSync(`codesign --verify --strict --verbose=2 "${macosSrcBin}"`, { stdio: "inherit" });
  } catch (error) {
    console.error("Failed to ad-hoc sign the macOS runner:", error.message);
    process.exit(1);
  }
}

fs.copyFileSync(macosSrcBin, macosDstBin);
fs.copyFileSync(macosSrcBin, macosDistStandalone);
fs.chmodSync(macosDstBin, 0o755);
fs.chmodSync(macosDistStandalone, 0o755);
console.log(`macOS Runner packaged: ${macosDstBin}`);

console.log("[LunarQuest] 2/3: Cross-compiling Windows Game Runner (x86_64 .exe)...");
const runnerWinDir = path.join(rootDir, "runners", "windows");
execSync("cargo build --release --target x86_64-pc-windows-gnu", {
  cwd: runnerWinDir,
  env,
  stdio: "inherit",
});
const winSrcBin = path.join(
  runnerWinDir,
  "target",
  "x86_64-pc-windows-gnu",
  "release",
  "lunarquest-runner-windows.exe"
);
const winDstBin = path.join(tauriResourcesDir, "lunarquest-runner-windows.exe");
const winDistStandalone = path.join(distRunnersDir, "lunarquest-runner.exe");
fs.copyFileSync(winSrcBin, winDstBin);
fs.copyFileSync(winSrcBin, winDistStandalone);
console.log(`Windows Runner packaged: ${winDstBin}`);

console.log("[LunarQuest] 3/3: Cross-compiling Linux Game Runner (x86_64 ELF static-pie)...");
const runnerLinuxDir = path.join(rootDir, "runners", "linux");
execSync("cargo rustc --release --target x86_64-unknown-linux-musl -- -C linker=rust-lld", {
  cwd: runnerLinuxDir,
  env,
  stdio: "inherit",
});
const linuxSrcBin = path.join(
  runnerLinuxDir,
  "target",
  "x86_64-unknown-linux-musl",
  "release",
  "lunarquest-runner-linux"
);
const linuxDstBin = path.join(tauriResourcesDir, "lunarquest-runner-linux");
const linuxDistStandalone = path.join(distRunnersDir, "lunarquest-runner-linux");
fs.copyFileSync(linuxSrcBin, linuxDstBin);
fs.copyFileSync(linuxSrcBin, linuxDistStandalone);
fs.chmodSync(linuxDstBin, 0o755);
fs.chmodSync(linuxDistStandalone, 0o755);
console.log(`Linux Runner packaged: ${linuxDstBin}`);

console.log("[LunarQuest] All 3 cross-platform runner binaries built & staged successfully.");
