import { APP_VERSION, RELEASE_FALLBACK_VERSION, RELEASE_BASE_URL, type PlatformKey } from "../content";

export interface ReleaseArtifact { id: string; platform: PlatformKey; label: string; detail: string; fileName: string; version: string; href: string; size: number | null; sha256: string | null; available: boolean; fallback: boolean; primary: boolean; }
export interface ReleaseIndex { version: string; manifestVersion: string | null; releaseDate: string | null; artifacts: ReleaseArtifact[]; totalBytes: number | null; primaryByPlatform: Partial<Record<PlatformKey, ReleaseArtifact>>; }
interface ReleaseManifest { version?: string; pub_date?: string; platforms?: Record<string, { url?: string; signature?: string }>; }
interface ArtifactSpec { id: string; platform: PlatformKey; label: string; detail: string; suffixes: string[]; primary: boolean; }

const SPECS: ArtifactSpec[] = [
  { id: "macos-arm64", platform: "macos", label: "macOS Apple Silicon", detail: "DMG / aarch64", suffixes: ["aarch64.dmg", "arm64.dmg", "macos.dmg"], primary: true },
  { id: "macos-universal", platform: "macos", label: "macOS Universal", detail: "DMG / x86_64 + arm64", suffixes: ["universal.dmg", "x64.dmg", "x86_64.dmg"], primary: false },
  { id: "windows-exe", platform: "windows", label: "Windows x64 Setup", detail: "EXE / NSIS", suffixes: ["x64-setup.exe", "x86_64-setup.exe"], primary: true },
  { id: "windows-msi", platform: "windows", label: "Windows x64 MSI", detail: "MSI / managed deployment", suffixes: ["x64_en-US.msi", "x64.msi", "en-US.msi"], primary: false },
  { id: "linux-deb", platform: "linux", label: "Linux x64 DEB", detail: "DEB / Debian + Ubuntu", suffixes: ["amd64.deb", "x86_64.deb"], primary: true },
  { id: "linux-rpm", platform: "linux", label: "Linux x64 RPM", detail: "RPM / Fedora + RHEL", suffixes: ["x86_64.rpm", "amd64.rpm"], primary: false },
  { id: "linux-appimage", platform: "linux", label: "Linux x64 AppImage", detail: "AppImage / portable", suffixes: ["x86_64.AppImage", "amd64.AppImage", "x86_64.appimage"], primary: false },
];
function normalizeVersion(value: string | null | undefined): string | null { return value?.trim().match(/\d+\.\d+\.\d+/)?.[0] ?? null; }
function semverParts(value: string): [number, number, number] { const [major = 0, minor = 0, patch = 0] = value.split(".").map((part) => Number.parseInt(part, 10) || 0); return [major, minor, patch]; }
function compareVersions(a: string, b: string): number { const left = semverParts(a); const right = semverParts(b); for (let i = 0; i < 3; i += 1) if (left[i] !== right[i]) return left[i] - right[i]; return 0; }
function versionFromFile(fileName: string): string | null { return fileName.match(/LunarQuest[_-](\d+\.\d+\.\d+)/i)?.[1] ?? null; }
function parseChecksums(text: string): Map<string, string> { const map = new Map<string, string>(); for (const line of text.split(/\r?\n/)) { const match = line.trim().match(/^([a-f0-9]{64})\s+(.+)$/i); if (match) map.set(match[2].trim(), match[1].toLowerCase()); } return map; }
function candidateNames(version: string, suffix: string): string[] { return suffix.endsWith(".rpm") ? [`LunarQuest-${version}-1.${suffix}`, `LunarQuest_${version}_${suffix}`] : [`LunarQuest_${version}_${suffix}`]; }
function latestChecksumName(checksums: Map<string, string>, suffixes: string[]): { fileName: string; version: string } | null {
  return [...checksums.keys()].filter((fileName) => suffixes.some((suffix) => fileName.endsWith(suffix))).map((fileName) => ({ fileName, version: versionFromFile(fileName) })).filter((entry): entry is { fileName: string; version: string } => Boolean(entry.version)).sort((a, b) => compareVersions(b.version, a.version))[0] ?? null;
}
function manifestCandidate(manifest: ReleaseManifest | null, suffix: string): string | null { if (!manifest?.platforms) return null; for (const platform of Object.values(manifest.platforms)) { const fileName = platform?.url?.split("/").pop() ?? ""; if (fileName.endsWith(suffix)) return fileName; } return null; }
async function probe(fileName: string): Promise<{ available: boolean; size: number | null }> {
  try {
    const response = await fetch(`${RELEASE_BASE_URL}/${encodeURIComponent(fileName)}`, { method: "HEAD", cache: "no-store" });
    const type = (response.headers.get("content-type") || "").toLowerCase();
    const header = response.headers.get("content-length");
    const length = header ? Number(header) : null;
    const available = response.ok && !type.includes("text/html") && (length === null || length >= 100_000);
    return { available, size: available && length && length > 0 ? length : null };
  } catch {
    return { available: false, size: null };
  }
}
async function resolveArtifact(spec: ArtifactSpec, version: string, checksums: Map<string, string>, manifest: ReleaseManifest | null): Promise<ReleaseArtifact> {
  const candidates: string[] = [];
  for (const suffix of spec.suffixes) candidates.push(...candidateNames(version, suffix));
  for (const suffix of spec.suffixes) { const latest = latestChecksumName(checksums, [suffix]); if (latest) candidates.push(latest.fileName); const fromManifest = manifestCandidate(manifest, suffix); if (fromManifest) candidates.push(fromManifest); }
  for (const fileName of [...new Set(candidates)]) {
    const result = await probe(fileName); if (!result.available) continue;
    const artifactVersion = versionFromFile(fileName) ?? version;
    return { id: spec.id, platform: spec.platform, label: spec.label, detail: spec.detail, fileName, version: artifactVersion, href: `${RELEASE_BASE_URL}/${encodeURIComponent(fileName)}`, size: result.size, sha256: checksums.get(fileName) ?? null, available: true, fallback: compareVersions(artifactVersion, version) < 0, primary: spec.primary };
  }
  const fallbackName = candidateNames(version, spec.suffixes[0])[0];
  return { id: spec.id, platform: spec.platform, label: spec.label, detail: spec.detail, fileName: fallbackName, version, href: `${RELEASE_BASE_URL}/${encodeURIComponent(fallbackName)}`, size: null, sha256: checksums.get(fallbackName) ?? null, available: false, fallback: false, primary: spec.primary };
}
export async function loadReleaseIndex(): Promise<ReleaseIndex> {
  const [manifestResult, checksumResult] = await Promise.allSettled([
    fetch(`${RELEASE_BASE_URL}/manifest.json`, { cache: "no-store" }).then((response) => response.ok ? (response.json() as Promise<ReleaseManifest>) : null),
    fetch(`${RELEASE_BASE_URL}/SHA256SUMS.txt`, { cache: "no-store" }).then((response) => response.ok ? response.text() : ""),
  ]);
  const manifest = manifestResult.status === "fulfilled" ? manifestResult.value : null;
  const checksums = checksumResult.status === "fulfilled" ? parseChecksums(checksumResult.value) : new Map<string, string>();
  const manifestVersion = normalizeVersion(manifest?.version);
  const version = [APP_VERSION, RELEASE_FALLBACK_VERSION, manifestVersion].filter((value): value is string => Boolean(value)).sort(compareVersions).at(-1) ?? RELEASE_FALLBACK_VERSION;
  const artifacts = await Promise.all(SPECS.map((spec) => resolveArtifact(spec, version, checksums, manifest)));
  const primaryByPlatform: ReleaseIndex["primaryByPlatform"] = {};
  for (const artifact of artifacts) if (artifact.primary) primaryByPlatform[artifact.platform] = artifact;
  const totalBytes = artifacts.every((artifact) => artifact.size) ? artifacts.reduce((sum, artifact) => sum + (artifact.size ?? 0), 0) : null;
  return { version, manifestVersion, releaseDate: manifest?.pub_date ?? null, artifacts, totalBytes, primaryByPlatform };
}
export function formatBytes(value: number | null): string { if (!value || value <= 0) return "SIZE PENDING"; if (value < 1024) return `${value} B`; if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`; return `${(value / (1024 * 1024)).toFixed(1)} MB`; }
export function exactBytes(value: number | null): string { return value && value > 0 ? `${value.toLocaleString()} B` : "Unavailable"; }
export function formatReleaseDate(value: string | null): string { if (!value) return "Date pending"; const date = new Date(value); return Number.isNaN(date.getTime()) ? "Date pending" : new Intl.DateTimeFormat("en", { year: "numeric", month: "short", day: "2-digit" }).format(date); }
