import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { marked } from "marked";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const LEGAL_DOCS = [
  {
    slug: "terms",
    file: "TERMS_OF_SERVICE.md",
    label: "Terms of Service",
    short: "Terms",
    summary: "Conditions for using LunarQuest, the desktop clients, runners, and community services.",
  },
  {
    slug: "privacy",
    file: "PRIVACY_POLICY.md",
    label: "Privacy Policy",
    short: "Privacy",
    summary: "What stays local, what the opt-in leaderboard receives, and how erasure works.",
  },
  {
    slug: "eula",
    file: "EULA.md",
    label: "End-User License Agreement",
    short: "EULA",
    summary: "License scope, redistribution restrictions, and responsibilities for the desktop application.",
  },
  {
    slug: "disclaimer",
    file: "DISCLAIMER.md",
    label: "Disclaimer",
    short: "Disclaimer",
    summary: "Non-affiliation notice, platform risk disclosure, and third-party trademark attribution.",
  },
  {
    slug: "data",
    file: "LEGAL_DATA_COLLECTION_CHARTER.md",
    label: "Data Collection Charter",
    short: "Data",
    summary: "The exact public fields used by the optional leaderboard and the data that is never collected.",
  },
  {
    slug: "license",
    file: "LICENSE",
    label: "Software License",
    short: "License",
    summary: "Proprietary source and binary licensing terms for Project Lunar.",
  },
];

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatDate(date) {
  return new Intl.DateTimeFormat("en", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function rewriteMarkdownLinks(html) {
  const map = {
    "TERMS_OF_SERVICE.md": "/legal/terms/",
    "PRIVACY_POLICY.md": "/legal/privacy/",
    "EULA.md": "/legal/eula/",
    "DISCLAIMER.md": "/legal/disclaimer/",
    "LEGAL_DATA_COLLECTION_CHARTER.md": "/legal/data/",
    "LICENSE": "/legal/license/",
    "LICENSE.md": "/legal/license/",
  };

  return html.replace(/href="([^"#]+\.md|LICENSE)(#[^"]*)?"/g, (match, target, hash = "") => {
    const fileName = path.basename(target);
    return `href="${map[fileName] || match.slice(6, -1)}${hash}"`;
  });
}

function renderDocument(doc, index) {
  const sourcePath = path.join(root, doc.file);
  const markdown = fs
    .readFileSync(sourcePath, "utf8")
    .replace(/✅/g, "Yes")
    .replace(/❌/g, "No")
    .replace(/⚠️?/g, "Caution")
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, "");

  const rendered = rewriteMarkdownLinks(marked.parse(markdown))
    .replace(/^\s*<h1[^>]*>[\s\S]*?<\/h1>/i, "")
    .replace(/<table>/g, '<div class="legal-table"><table>')
    .replace(/<\/table>/g, "</table></div>");
  const updated = formatDate(fs.statSync(sourcePath).mtime);
  const nav = LEGAL_DOCS.map(
    (item, itemIndex) => `<a href="/legal/${item.slug}/"${item.slug === doc.slug ? ' aria-current="page"' : ""}><span>${String(itemIndex + 1).padStart(2, "0")}</span>${escapeHtml(item.short)}</a>`
  ).join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#000000">
<meta name="description" content="${escapeHtml(doc.summary)}">
<title>${escapeHtml(doc.label)} — LunarQuest</title>
<link rel="icon" href="/lunar-mark.svg" type="image/svg+xml">
<link rel="preload" href="/fonts/inter-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/jetbrains-mono-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/legal/legal.css">
</head>
<body>
<div class="legal-grid" aria-hidden="true"></div>
<header class="legal-header">
  <a class="legal-brand" href="/" aria-label="LunarQuest home">
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><rect x="0.5" y="0.5" width="31" height="31" rx="6.5" stroke="currentColor" stroke-opacity="0.16"/><path d="M16 5.25 25.6 10.75v10.5L16 26.75 6.4 21.25v-10.5L16 5.25Z" stroke="currentColor" stroke-opacity="0.32" stroke-width="1.1"/><path d="M20.34 10.12a7.45 7.45 0 1 0 0 11.76 8.3 8.3 0 0 1 0-11.76Z" fill="currentColor"/><path d="M22.7 7.25v3.6M20.9 9.05h3.6" stroke="currentColor" stroke-opacity="0.72" stroke-width="1.1"/></svg>
    <span>LUNARQUEST</span><span class="legal-badge">LEGAL</span>
  </a>
  <nav aria-label="Legal navigation">
    <a href="/">Main site</a>
    <a href="/legal/">All documents</a>
    <a href="/#faq">FAQ</a>
    <a href="https://lunarquest-leaderboard.pages.dev">Leaderboard</a>
  </nav>
</header>
<main class="legal-shell">
  <aside class="legal-sidebar">
    <div class="legal-kicker">Legal / ${String(index + 1).padStart(2, "0")}</div>
    <h1>${escapeHtml(doc.label)}</h1>
    <p>${escapeHtml(doc.summary)}</p>
    <div class="legal-meta"><span>Source updated</span><span>${updated}</span></div>
    <nav aria-label="Legal documents">${nav}</nav>
  </aside>
  <article class="legal-content">${rendered}</article>
</main>
<footer class="legal-footer">
  <span>Project Lunar / independent software</span>
  <div><a href="/legal/">Legal center</a><a href="mailto:contact.theraj01@gmail.com">Contact</a><a href="/">Back to LunarQuest</a></div>
</footer>
</body>
</html>`;
}

function renderHub() {
  const items = LEGAL_DOCS.map((doc, index) => {
    const updated = formatDate(fs.statSync(path.join(root, doc.file)).mtime);
    return `<a class="legal-card" href="/legal/${doc.slug}/">
      <span class="legal-card-index">${String(index + 1).padStart(2, "0")}</span>
      <span class="legal-card-copy"><strong>${escapeHtml(doc.label)}</strong><span>${escapeHtml(doc.summary)}</span></span>
      <span class="legal-card-meta"><span>${updated}</span><span>Open</span></span>
    </a>`;
  }).join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#000000">
<meta name="description" content="LunarQuest terms, privacy policy, EULA, disclaimer, data charter, and software license.">
<title>Legal Center — LunarQuest</title>
<link rel="icon" href="/lunar-mark.svg" type="image/svg+xml">
<link rel="preload" href="/fonts/inter-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/jetbrains-mono-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/legal/legal.css">
</head>
<body>
<div class="legal-grid" aria-hidden="true"></div>
<header class="legal-header">
  <a class="legal-brand" href="/" aria-label="LunarQuest home">
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><rect x="0.5" y="0.5" width="31" height="31" rx="6.5" stroke="currentColor" stroke-opacity="0.16"/><path d="M16 5.25 25.6 10.75v10.5L16 26.75 6.4 21.25v-10.5L16 5.25Z" stroke="currentColor" stroke-opacity="0.32" stroke-width="1.1"/><path d="M20.34 10.12a7.45 7.45 0 1 0 0 11.76 8.3 8.3 0 0 1 0-11.76Z" fill="currentColor"/><path d="M22.7 7.25v3.6M20.9 9.05h3.6" stroke="currentColor" stroke-opacity="0.72" stroke-width="1.1"/></svg>
    <span>LUNARQUEST</span><span class="legal-badge">LEGAL</span>
  </a>
  <nav aria-label="Legal navigation">
    <a href="/">Main site</a>
    <a href="/legal/" aria-current="page">All documents</a>
    <a href="/#faq">FAQ</a>
    <a href="https://lunarquest-leaderboard.pages.dev">Leaderboard</a>
  </nav>
</header>
<main class="legal-hub">
  <div class="legal-kicker"><span class="legal-dot"></span>Public documents / no account required</div>
  <h1>Legal, in<br><span>plain sight.</span></h1>
  <p class="legal-intro">The terms that govern the app, the optional leaderboard, and this site. Every document is hosted here and has a stable URL.</p>
  <div class="legal-card-list">${items}</div>
</main>
<footer class="legal-footer">
  <span>Project Lunar / independent software</span>
  <div><a href="/">Main site</a><a href="/#faq">FAQ</a><a href="mailto:contact.theraj01@gmail.com">Contact</a></div>
</footer>
</body>
</html>`;
}

export function buildLegalDocs(targetRoot) {
  const legalRoot = path.join(targetRoot, "legal");
  fs.mkdirSync(legalRoot, { recursive: true });

  LEGAL_DOCS.forEach((doc, index) => {
    const directory = path.join(legalRoot, doc.slug);
    fs.rmSync(directory, { recursive: true, force: true });
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(directory, "index.html"), renderDocument(doc, index));
  });

  fs.writeFileSync(path.join(legalRoot, "index.html"), renderHub());
}
