import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { marked } from "marked";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Single source of truth for the published revision date on every legal surface. */
const LEGAL_REVISION_DATE = "November 21, 2026";

/** Configurable legal contact. Set LEGAL_CONTACT_EMAIL in the build environment to override. */
const CONTACT_EMAIL = process.env.LEGAL_CONTACT_EMAIL || "contact.theraj01@gmail.com";

/** Canonical non-affiliation notice. Keep verbatim on every public surface. */
const NON_AFFILIATION_NOTICE =
  "LunarQuest is an independent, unofficial utility and is not affiliated with, endorsed by, sponsored by, or connected to Discord Inc., Valve Corporation, Riot Games, Sony Interactive Entertainment, Rockstar Games, or any listed game publisher. All trademarks, service marks, and game titles belong to their respective owners.";

const LEGAL_DOCS = [
  {
    slug: "terms",
    file: "docs/legal/TERMS_OF_SERVICE.md",
    label: "Terms of Service",
    short: "Terms",
    summary: "Conditions for using LunarQuest, the desktop clients, runners, and community services.",
  },
  {
    slug: "privacy",
    file: "docs/legal/PRIVACY_POLICY.md",
    label: "Privacy Policy",
    short: "Privacy",
    summary: "What stays local, what the opt-in leaderboard receives, and how erasure works.",
  },
  {
    slug: "eula",
    file: "docs/legal/EULA.md",
    label: "End-User License Agreement",
    short: "EULA",
    summary: "License scope, redistribution restrictions, and responsibilities for the desktop application.",
  },
  {
    slug: "disclaimer",
    file: "docs/legal/DISCLAIMER.md",
    label: "Disclaimer",
    short: "Disclaimer",
    summary: "Non-affiliation notice, platform risk disclosure, and third-party trademark attribution.",
  },
  {
    slug: "dmca",
    file: "docs/legal/DMCA_POLICY.md",
    label: "DMCA & IP Takedown",
    short: "DMCA",
    summary: "How rights holders request review or removal of a title, mark, or feature.",
    path: "/dmca/",
  },
  {
    slug: "data",
    file: "docs/legal/LEGAL_DATA_COLLECTION_CHARTER.md",
    label: "Data Collection Charter",
    short: "Data",
    summary: "The exact public fields used by the optional leaderboard and the data that is never collected.",
  },
  {
    slug: "license",
    file: "LICENSE",
    label: "Software License",
    short: "License",
    summary: "Proprietary closed-source licensing and distribution terms for LunarQuest.",
  },
  {
    slug: "accessibility",
    file: "docs/legal/ACCESSIBILITY.md",
    label: "Accessibility Statement",
    short: "A11Y",
    summary: "WCAG 2.2 AA conformance target, keyboard operation, motion and contrast controls, and feedback channels.",
  },
  {
    slug: "notices",
    file: "docs/legal/OPEN_SOURCE_NOTICES.md",
    label: "Open-Source Licenses",
    short: "Notices",
    summary: "Attributions for every MIT, Apache-2.0, BSD, and ISC dependency bundled with LunarQuest.",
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
    "ACCESSIBILITY.md": "/legal/accessibility/",
    "DMCA_POLICY.md": "/dmca/",
    "OPEN_SOURCE_NOTICES.md": "/legal/notices/",
    "LICENSE": "/legal/license/",
    "LICENSE.md": "/legal/license/",
  };

  return html.replace(/href="([^"#]+\.md|LICENSE)(#[^"]*)?"/g, (match, target, hash = "") => {
    const fileName = path.basename(target);
    return `href="${map[fileName] || match.slice(6, -1)}${hash}"`;
  });
}

function sanitizeTrustedHtml(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<(iframe|object|embed|link|meta|style|form|base|template|svg|math)\b[\s\S]*?(?:<\/\1>|\/?>)/gi, "")
    .replace(/\s(srcdoc|formaction|action)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\s(href|src)\s*=\s*(["'])\s*(?:javascript|data|vbscript|file|blob):[^"']*\2/gi, "")
    .replace(/\s(href|src)\s*=\s*(?:javascript|data|vbscript|file|blob):[^\s>]*/gi, "")
    .replace(/\son\w+\s*=\s*"[^"]*"/gi, "")
    .replace(/\son\w+\s*=\s*'[^']*'/gi, "")
    .replace(/\son\w+\s*=\s*[^\s>]+/gi, "");
}

function renderDocument(doc, index) {
  const sourcePath = path.join(root, doc.file);
  const markdown = fs
    .readFileSync(sourcePath, "utf8")
    .replace(/\u2705/g, "Yes")
    .replace(/\u274C/g, "No")
    .replace(/\u26A0\uFE0F?/g, "Caution")
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, "");

  const rendered = sanitizeTrustedHtml(
    rewriteMarkdownLinks(marked.parse(markdown))
      .replace(/^\s*<h1[^>]*>[\s\S]*?<\/h1>/i, "")
      .replace(/<table>/g, '<div class="legal-table"><table>')
      .replace(/<\/table>/g, "</table></div>")
  );
  const updated = LEGAL_REVISION_DATE;
  const nav = LEGAL_DOCS.map(
    (item, itemIndex) => `<a href="${item.path || `/legal/${item.slug}/`}"${item.slug === doc.slug ? ' aria-current="page"' : ""}><span>${String(itemIndex + 1).padStart(2, "0")}</span>${escapeHtml(item.short)}</a>`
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
    <img src="/lunar-mark.svg" alt="" width="24" height="24">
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
  <span class="legal-disclaimer">${escapeHtml(NON_AFFILIATION_NOTICE)}</span>
  <div><a href="/legal/">Legal center</a><a href="/dmca/">Takedown</a><a href="mailto:${CONTACT_EMAIL}">Contact</a><a href="/">Back to LunarQuest</a></div>
</footer>
</body>
</html>`;
}

function renderHub() {
  const items = LEGAL_DOCS.map((doc, index) => {
    const updated = LEGAL_REVISION_DATE;
    return `<a class="legal-card" href="${doc.path || `/legal/${doc.slug}/`}">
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
    <img src="/lunar-mark.svg" alt="" width="24" height="24">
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
  <span class="legal-disclaimer">${escapeHtml(NON_AFFILIATION_NOTICE)}</span>
  <div><a href="/">Main site</a><a href="/#faq">FAQ</a><a href="/dmca/">Takedown</a><a href="mailto:${CONTACT_EMAIL}">Contact</a></div>
</footer>
</body>
</html>`;
}

export function buildLegalDocs(targetRoot) {
  const legalRoot = path.join(targetRoot, "legal");
  fs.mkdirSync(legalRoot, { recursive: true });

  LEGAL_DOCS.forEach((doc, index) => {
    const directory = doc.path ? path.join(targetRoot, doc.path) : path.join(legalRoot, doc.slug);
    fs.rmSync(directory, { recursive: true, force: true });
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(directory, "index.html"), renderDocument(doc, index));
  });

  fs.writeFileSync(path.join(legalRoot, "index.html"), renderHub());
}

/** Desktop-only ids kept stable for the LegalDocsModal. */
const DESKTOP_ID = { terms: "tos", data: "charter", dmca: "dmca", notices: "notices" };

/** Strip the leading H1 so the modal can render its own heading. */
function markdownToModalHtml(file) {
  const sourcePath = path.join(root, file);
  const markdown = fs
    .readFileSync(sourcePath, "utf8")
    .replace(/\u2705/g, "Yes")
    .replace(/\u274C/g, "No")
    .replace(/\u26A0\uFE0F?/g, "Caution")
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, "");

  const rendered = rewriteMarkdownLinks(marked.parse(markdown))
    .replace(/^\s*<h1[^>]*>[\s\S]*?<\/h1>/i, "")
    .replace(/<table>/g, '<div class="legal-table"><table>')
    .replace(/<\/table>/g, "</table></div>");

  return sanitizeTrustedHtml(rendered).trim();
}

/**
 * Emit the TypeScript module consumed by the desktop LegalDocsModal so the app and the
 * Cloudflare legal pages both render from the exact same markdown sources.
 */
export function buildLegalDesktopModule(outputPath) {
  const docs = LEGAL_DOCS.map((doc) => {
    const sourcePath = path.join(root, doc.file);
    return {
      id: DESKTOP_ID[doc.slug] || doc.slug,
      label: doc.label,
      short: doc.short,
      summary: doc.summary,
      updated: LEGAL_REVISION_DATE,
      html: markdownToModalHtml(doc.file),
    };
  });

  const module = `// Generated by scripts/build-legal.mjs — do not edit by hand.
// Source: docs/legal/*.md + LICENSE
export interface LegalDocument {
  id: string;
  label: string;
  short: string;
  summary: string;
  updated: string;
  html: string;
}

export const LEGAL_DOCUMENTS: LegalDocument[] = ${JSON.stringify(docs, null, 2)};

export const LEGAL_UPDATED = ${JSON.stringify(docs[0]?.updated ?? "")};
`;

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, module);
  return outputPath;
}

if (process.argv[1] && process.argv[1].endsWith("build-legal.mjs")) {
  const publicRoot = path.join(root, "cloudflare-web", "sites", "main");
  buildLegalDocs(publicRoot);
  console.log("Built legal docs in", publicRoot);
}
