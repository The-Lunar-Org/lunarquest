#!/usr/bin/env node
/**
 * Build-path scrubbing for release binaries.
 *
 * `.cargo/config.toml` covers the common prefixes. These helpers add the exact home directory
 * and checkout path at build time so `/Users/<name>/...` and `C:\Users\<name>\...` never appear
 * in a release binary, panic string, or debug-info section.
 */
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const PLACEHOLDER = "/build/project";

function normalize(value) {
  return String(value || "").replace(/[\\/]+$/, "");
}

function flag(from, to) {
  const value = normalize(from);
  // Cargo splits RUSTFLAGS on whitespace, so a path containing a space cannot be represented
  // safely here. The home-directory remap still removes the personal prefix in that case.
  if (!value || /\s/.test(value)) return "";
  return `--remap-path-prefix=${value}=${to}`;
}

/** Return RUSTFLAGS with the current machine's home and checkout paths remapped. */
export function releaseRustFlags(existing = process.env.RUSTFLAGS || "", cwd = process.cwd()) {
  const home = process.env.USERPROFILE || os.homedir();
  const checkout = path.resolve(cwd);
  const additions = [
    flag(home, PLACEHOLDER),
    flag(checkout, PLACEHOLDER),
    flag(process.env.CARGO_HOME, "/build/cargo"),
    flag(process.env.RUSTUP_HOME, "/build/rustup"),
  ].filter(Boolean);
  return [existing, ...additions].filter(Boolean).join(" ");
}

/** Environment object suitable for execSync/execFileSync cargo or tauri invocations. */
export function releaseEnv(env = process.env, cwd = process.cwd()) {
  return { ...env, RUSTFLAGS: releaseRustFlags(env.RUSTFLAGS || "", cwd) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(`${releaseRustFlags()}\n`);
}
