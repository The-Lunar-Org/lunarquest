/**
 * Canonical SHA-256 manifest generation for the release staging directory.
 *
 * Every release pipeline step (macOS staging, remote Windows copies, remote Linux copies) must use
 * this module so `SHA256SUMS.txt` always describes the exact bytes currently in the staged folder.
 * Filenames are recorded relative to the release root, recursively, which keeps nested artifact
 * layouts working without losing or duplicating entries.
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";

export const RELEASE_ARTIFACT_PATTERN = /\.(exe|msi|deb|dmg|rpm|appimage|tar\.gz|nsis\.zip)$/i;

export function sha256File(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

export function listReleaseArtifacts(directory) {
  if (!fs.existsSync(directory) || !fs.statSync(directory).isDirectory()) {
    throw new Error(`Release staging directory not found: ${directory}`);
  }
  const artifacts = [];
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      if (!entry.isFile() || !RELEASE_ARTIFACT_PATTERN.test(entry.name)) continue;
      artifacts.push({
        name: entry.name,
        relative: path.relative(directory, full).split(path.sep).join("/"),
        full,
      });
    }
  };
  walk(directory);
  return artifacts.sort((left, right) => left.relative.localeCompare(right.relative));
}

/** Regenerate `SHA256SUMS.txt` from the exact staged directory and return the written lines. */
export function writeReleaseSums(directory) {
  const artifacts = listReleaseArtifacts(directory);
  const lines = artifacts.map(
    (artifact) => `${sha256File(artifact.full)}  ${artifact.relative}`
  );
  const manifestPath = path.join(directory, "SHA256SUMS.txt");
  // Never write the manifest through a planted symlink.
  try {
    if (fs.lstatSync(manifestPath).isSymbolicLink()) {
      throw new Error("Refusing to write SHA256SUMS.txt through a symlink");
    }
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
  fs.writeFileSync(manifestPath, `${lines.join("\n")}\n`, "utf8");
  return lines;
}

/**
 * Verify a manifest against disk in both directions: every listed hash must match an existing file,
 * and every staged artifact must be listed. This catches both stale hashes and newly copied
 * installers that never made it into the manifest.
 */
export function verifyReleaseSums(directory) {
  const failures = [];
  const manifestPath = path.join(directory, "SHA256SUMS.txt");
  if (!fs.existsSync(manifestPath)) {
    return ["Missing SHA256SUMS.txt"];
  }

  const listed = new Map();
  const lines = fs
    .readFileSync(manifestPath, "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  for (const line of lines) {
    const match = line.match(/^([a-f0-9]{64})\s{2}(.+)$/);
    if (!match) {
      failures.push(`SHA256SUMS.txt has an invalid line: ${line}`);
      continue;
    }
    const [, expected, relative] = match;
    const normalized = relative.split(path.sep).join("/");
    if (
      normalized.startsWith("/") ||
      normalized.startsWith("../") ||
      normalized.split("/").includes("..")
    ) {
      failures.push(`SHA256SUMS.txt lists an unsafe path: ${relative}`);
      continue;
    }
    const full = path.join(directory, normalized);
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) {
      failures.push(`SHA256SUMS.txt lists missing artifact: ${relative}`);
      continue;
    }
    const actual = sha256File(full);
    if (actual !== expected) {
      failures.push(`SHA256SUMS.txt hash mismatch for ${relative}`);
    }
    listed.set(normalized, expected);
  }

  for (const artifact of listReleaseArtifacts(directory)) {
    if (!listed.has(artifact.relative)) {
      failures.push(`SHA256SUMS.txt is missing staged artifact: ${artifact.relative}`);
    }
  }

  return failures;
}

if (process.argv[1] && process.argv[1].endsWith("release-sums.mjs")) {
  const dir = process.argv[2] || path.join(process.cwd(), "cloudflare-web/sites/main/releases");
  const lines = writeReleaseSums(dir);
  console.log(`Updated SHA256SUMS.txt in ${dir} (${lines.length} artifacts)`);
}
