#!/usr/bin/env node
/**
 * Build the combined installer license shown by the Windows NSIS page and MSI dialog.
 *
 * Tauri's `bundle.licenseFile` accepts a single file. We concatenate the EULA, Terms,
 * Privacy Policy and Disclaimer into a plain-text copy plus a properly escaped RTF
 * (Tauri's MSI path copies the text into RTF without escaping braces/backslashes).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const legalDir = path.join(root, "docs", "legal");
const outDir = path.join(root, "src-tauri");
const outTxt = path.join(outDir, "installer-license.txt");
const outRtf = path.join(outDir, "installer-license.rtf");

const DOCUMENTS = [
  ["EULA.md", "END-USER LICENSE AGREEMENT"],
  ["TERMS_OF_SERVICE.md", "TERMS OF SERVICE"],
  ["PRIVACY_POLICY.md", "PRIVACY POLICY"],
  ["DISCLAIMER.md", "LEGAL DISCLAIMER"],
];

function stripMarkdown(markdown) {
  return markdown
    .replace(/\r\n/g, "\n")
    .replace(/^---+\s*$/gm, "-".repeat(72))
    .replace(/^#{1,6}\s+(.+)$/gm, (_, title) => {
      const clean = title.replace(/\*\*/g, "").trim().toUpperCase();
      return `\n${clean}\n${"-".repeat(Math.min(clean.length, 72))}`;
    })
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^\s*[-*]\s+/gm, "- ")
    .replace(/^\s*>\s?/gm, "")
    .replace(/<\/?[^>]+>/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function rtfEscape(text) {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/\{/g, "\\{")
    .replace(/\}/g, "\\}")
    .replace(/\n/g, "\\par\n")
    .replace(/[^\x00-\x7F]/g, (character) => {
      const code = character.codePointAt(0);
      if (code > 0xffff) return "";
      return `\\u${code > 0x7fff ? code - 0x10000 : code}?`;
    });
}

function toRtf(text) {
  return [
    "{\\rtf1\\ansi\\ansicpg1252\\deff0\\nouicompat\\deflang1033",
    "{\\fonttbl{\\f0\\fnil\\fcharset0 Calibri;}}",
    "{\\*\\generator LunarQuest Installer;}\\viewkind4\\uc1",
    "\\pard\\sa200\\sl276\\slmult1\\f0\\fs20",
    rtfEscape(text),
    "}",
  ].join("\n");
}

export function buildInstallerLicense() {
  const header = [
    "LUNARQUEST INSTALLER LICENSE AGREEMENT",
    "=".repeat(72),
    "",
    "By selecting \"I Agree\" and continuing the installation, you confirm that you have read",
    "and accept the agreements below. The same legal suite is available inside the app under",
    "Settings -> Legal, and the current revision date is shown at the end of this document.",
    "",
  ].join("\n");

  const sections = DOCUMENTS.map(([file, title]) => {
    const source = fs.readFileSync(path.join(legalDir, file), "utf8");
    return [
      "=".repeat(72),
      title,
      "=".repeat(72),
      "",
      stripMarkdown(source),
    ].join("\n");
  });

  const text = `${header}\n${sections.join("\n\n")}\n`;

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(outTxt, text, "utf8");
  fs.writeFileSync(outRtf, toRtf(text), "utf8");
  console.log(
    `Installer license generated -> ${path.relative(root, outTxt)} (also .rtf, ${(text.length / 1024).toFixed(1)} KB)`
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildInstallerLicense();
}
