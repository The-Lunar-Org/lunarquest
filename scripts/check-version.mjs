import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const failures = [];
const sourceOnly = process.argv.includes("--source-only");

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), "utf8");
}

function assert(condition, message) {
  if (!condition) failures.push(message);
}

function assertVersion(relativePath, expected) {
  assert(read(relativePath).includes(expected), `${relativePath} is missing ${expected}`);
}

function cargoLockVersion(relativePath, packageName) {
  const lock = read(relativePath);
  const escaped = packageName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = lock.match(
    new RegExp(`\\[\\[package\\]\\]\\r?\\nname = "${escaped}"\\r?\\nversion = "([^"]+)"`)
  );
  return match?.[1] ?? null;
}

function sha256(relativePath) {
  return crypto
    .createHash("sha256")
    .update(fs.readFileSync(path.join(root, relativePath)))
    .digest("hex");
}

const version = JSON.parse(read("package.json")).version;
assert(/^\d+\.\d+\.\d+$/.test(version), `package.json version "${version}" is not SemVer`);

assertVersion("src-tauri/tauri.conf.json", `"version": "${version}"`);
assertVersion("src-tauri/Cargo.toml", `version = "${version}"`);
const changelogSource = read("src/data/changelog.ts");
assertVersion("src/data/changelog.ts", `CURRENT_VERSION = "${version}"`);
assert(
  changelogSource.includes(`version: "${version}"`) && changelogSource.includes("isLatest: true"),
  "src/data/changelog.ts must expose the current release entry"
);
assertVersion("CHANGELOG.md", `## [${version}]`);
assertVersion("README.md", `Release-v${version}`);
assertVersion("README.md", `Downloads (v${version} Release)`);
assertVersion("README.md", `LunarQuest_${version}_aarch64.dmg`);
assertVersion("src/landing/content.ts", "APP_VERSION = CURRENT_VERSION");
assertVersion("src/landing/content.ts", "export const INSTALLER_VERSION");
assertVersion("lunarquest-extension/manifest.json", `"version": "${version}"`);
assertVersion("lunarquest-extension/popup.html", `v${version}`);
assertVersion("src-tauri/src/lib.rs", `LunarQuest-Desktop-App/${version}`);
assertVersion("src-tauri/src/lib.rs", `"version": "v${version}"`);
assertVersion("cloudflare-web/public/install.sh", version);
assertVersion("cloudflare-web/public/install.ps1", version);

assert(
  read("src-tauri/tauri.conf.json").includes(`"signingIdentity": "-"`),
  'src-tauri/tauri.conf.json must set macOS "signingIdentity": "-" (ad-hoc)'
);
assert(
  read("src-tauri/tauri.conf.json").includes(`"publisher": "Project Lunar"`),
  "src-tauri/tauri.conf.json must set bundle.publisher for Windows VERSIONINFO"
);
assert(
  read("src-tauri/Cargo.toml").includes("opt-level = 3"),
  "src-tauri release profile must use opt-level = 3 (avoid section-merging AV heuristics)"
);
assert(
  fs.existsSync(path.join(root, "scripts/bump-version.mjs")),
  "missing scripts/bump-version.mjs version governor"
);

const mainLockVersion = cargoLockVersion("src-tauri/Cargo.lock", "lunarquest");
assert(mainLockVersion === version, `src-tauri/Cargo.lock is ${mainLockVersion}, expected ${version}`);

for (const runner of ["macos", "windows", "linux"]) {
  const directory = `runners/${runner}`;
  assertVersion(`${directory}/Cargo.toml`, `version = "${version}"`);
  const locked = cargoLockVersion(`${directory}/Cargo.lock`, `lunarquest-runner-${runner}`);
  assert(locked === version, `${directory}/Cargo.lock is ${locked}, expected ${version}`);
}

const workflow = read(".github/workflows/release.yml");
assert(
  workflow.includes("tag_name: ${{ github.ref_name }}"),
  "release workflow must derive tag_name from github.ref_name"
);
assert(
  workflow.includes("name: LunarQuest ${{ github.ref_name }}"),
  "release workflow must derive release name from github.ref_name"
);
assert(!/tag_name:\s*v\d+\.\d+\.\d+/.test(workflow), "release workflow contains a hardcoded tag_name");

const buildDmg = read("scripts/build-dmg.sh");
assert(buildDmg.includes('VERSION="$(node -p "require(\'./package.json\').version")"'), "build-dmg.sh must derive the version");
assert(!/LunarQuest_\d+\.\d+\.\d+/.test(buildDmg), "build-dmg.sh contains a hardcoded DMG version");

if (!sourceOnly) {
  const downloadsDirectory = "cloudflare-web/sites/main/downloads";
  const downloadsPage = `${downloadsDirectory}/index.html`;
  const dmgName = `LunarQuest_${version}_aarch64.dmg`;
  const installerNames = [
    dmgName,
    `LunarQuest_${version}_x64-setup.exe`,
    `LunarQuest_${version}_x64_en-US.msi`,
    `LunarQuest_${version}_amd64.deb`,
    `LunarQuest-${version}-1.x86_64.rpm`,
  ];
  const dmgPath = `${downloadsDirectory}/${dmgName}`;

  assertVersion(downloadsPage, `v${version}`);
  assert(fs.existsSync(path.join(root, dmgPath)), `missing hosted installer ${dmgPath}`);
  for (const installerName of installerNames) {
    assertVersion(downloadsPage, installerName);
    assert(
      fs.existsSync(path.join(root, downloadsDirectory, installerName)),
      `missing hosted installer ${downloadsDirectory}/${installerName}`
    );
  }

  if (fs.existsSync(path.join(root, dmgPath))) {
    const dmgHash = sha256(dmgPath);
    const checksums = read(`${downloadsDirectory}/SHA256SUMS.txt`);
    assert(checksums.includes(`${dmgHash}  ${dmgName}`), `SHA256SUMS.txt does not match ${dmgName}`);
    assertVersion(downloadsPage, dmgHash);
  }

  for (const line of read(`${downloadsDirectory}/SHA256SUMS.txt`)
    .split("\n")
    .map((entry) => entry.trim())
    .filter(Boolean)) {
    const match = line.match(/^([a-f0-9]{64})\s{2}(.+)$/);
    assert(Boolean(match), `invalid checksum line: ${line}`);
    if (!match) continue;
    const artifactPath = `${downloadsDirectory}/${match[2]}`;
    assert(fs.existsSync(path.join(root, artifactPath)), `missing checksummed artifact ${artifactPath}`);
    if (fs.existsSync(path.join(root, artifactPath))) {
      assert(sha256(artifactPath) === match[1], `checksum mismatch for ${artifactPath}`);
    }
  }

  const cloudflareIndex = read("cloudflare-web/sites/main/index.html");
  const assets = [...cloudflareIndex.matchAll(/(?:src|href)="\.\/(assets\/[^"]+)"/g)].map(
    (match) => match[1]
  );
  assert(assets.length > 0, "Cloudflare landing index does not reference built assets");
  for (const asset of assets) {
    assert(fs.existsSync(path.join(root, "cloudflare-web/sites/main", asset)), `missing built asset ${asset}`);
  }
  const landingScript = assets.find((asset) => asset.endsWith(".js"));
  if (landingScript) {
    assert(
      read(`cloudflare-web/sites/main/${landingScript}`).includes(version),
      `Cloudflare landing bundle does not contain version ${version}; run pnpm cf:build`
    );
  }
}

if (failures.length > 0) {
  console.error(`Version consistency failed for ${version}:`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`Version consistency verified: ${version}`);
