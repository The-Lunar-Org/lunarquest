import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { buildLegalDocs } from "./build-legal.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const publicRoot = path.join(root, "cloudflare-web", "sites", "main");
const landingHtml = path.join(dist, "landing.html");
const sourceAssets = path.join(dist, "assets");
const targetAssets = path.join(publicRoot, "assets");

if (!fs.existsSync(landingHtml) || !fs.existsSync(sourceAssets)) {
  throw new Error("Run pnpm build before preparing the Cloudflare output.");
}

fs.rmSync(targetAssets, { recursive: true, force: true });
fs.cpSync(sourceAssets, targetAssets, { recursive: true });

// Keep exactly the asset files the landing page references, so shared chunks
// (e.g. the changelog chunk imported by landing content) are never deleted.
const landingHtmlContent = fs.readFileSync(landingHtml, "utf8");
const referencedAssets = new Set(
  [...landingHtmlContent.matchAll(/(?:src|href)="\.\/assets\/([^"]+)"/g)].map((match) => match[1])
);
for (const entry of fs.readdirSync(targetAssets)) {
  if (!referencedAssets.has(entry)) {
    fs.rmSync(path.join(targetAssets, entry), { force: true });
  }
}

fs.copyFileSync(landingHtml, path.join(publicRoot, "index.html"));

const fontSource = path.join(root, "public", "fonts");
const fontTarget = path.join(publicRoot, "fonts");
if (fs.existsSync(fontSource)) {
  fs.mkdirSync(fontTarget, { recursive: true });
  fs.cpSync(fontSource, fontTarget, { recursive: true });
}

const markSource = path.join(root, "public", "lunar-mark.svg");
if (fs.existsSync(markSource)) {
  fs.copyFileSync(markSource, path.join(publicRoot, "lunar-mark.svg"));
}

buildLegalDocs(publicRoot);

console.log("Cloudflare Pages output prepared in cloudflare-web/sites/main.");
