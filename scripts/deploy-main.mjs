#!/usr/bin/env node
/**
 * Guarded main-site deploy. Refuses to publish unless the verified release artifacts for the
 * current version are present, so a local `wrangler pages deploy` can never wipe the binaries.
 */
import { execFileSync } from "child_process";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const npx = process.platform === "win32" ? "npx.cmd" : "npx";

execFileSync(
  process.execPath,
  ["scripts/verify-release-assets.mjs", "cloudflare-web/sites/main/releases", "--require-primary"],
  { cwd: root, stdio: "inherit" }
);

execFileSync(
  npx,
  [
    "--yes",
    "wrangler@4.163.0",
    "pages",
    "deploy",
    "./sites/main",
    "--project-name",
    "lunarquest",
    "--branch",
    "main",
    "--commit-dirty=true",
  ],
  { cwd: path.join(root, "cloudflare-web"), stdio: "inherit" }
);
