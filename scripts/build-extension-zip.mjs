#!/usr/bin/env node
/**
 * Builds a Chrome Web Store-ready ZIP of the companion extension.
 *
 * The store build cannot carry a per-install loopback token, so the injected bridge placeholder is
 * stripped and the worker discovers the desktop app over the /handshake endpoint instead.
 *
 * Output: dist-extension/LunarQuest-Extension-v<version>.zip (manifest.json at the archive root).
 */
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceDir = path.join(root, "lunarquest-extension");
const version = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;

const FILES = ["manifest.json", "content.js", "bridge.js", "background.js", "popup.html", "popup.js"];
const ICONS = ["icons/icon-32.png", "icons/icon-48.png", "icons/icon-128.png"];

const outDir = path.join(root, "dist-extension");
fs.mkdirSync(outDir, { recursive: true });
const stage = fs.mkdtempSync(path.join(outDir, "stage-"));

for (const file of FILES) {
  const content = fs
    .readFileSync(path.join(sourceDir, file), "utf8")
    .replaceAll("__LQ_BRIDGE_URL__", "");
  fs.writeFileSync(path.join(stage, file), content);
}
for (const icon of ICONS) {
  const destination = path.join(stage, icon);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(path.join(sourceDir, icon), destination);
}

const manifest = JSON.parse(fs.readFileSync(path.join(stage, "manifest.json"), "utf8"));
if (manifest.version !== version) {
  throw new Error(
    `Extension manifest version ${manifest.version} does not match package.json ${version}`
  );
}

const zipPath = path.join(outDir, `LunarQuest-Extension-v${version}.zip`);
fs.rmSync(zipPath, { force: true });
execFileSync("zip", ["-r", "-X", "-q", zipPath, "."], { cwd: stage, stdio: "inherit" });
fs.rmSync(stage, { recursive: true, force: true });

const bytes = fs.readFileSync(zipPath);
const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
console.log(`Built ${path.relative(root, zipPath)} (${(bytes.length / 1024).toFixed(1)} KB)`);
console.log(`version: ${version}`);
console.log(`sha256:  ${sha256}`);
