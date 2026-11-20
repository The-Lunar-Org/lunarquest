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
assertVersion("src/landing/content.ts", "APP_VERSION = CURRENT_VERSION");
assertVersion("src/landing/content.ts", "export const INSTALLER_VERSION");
assertVersion("lunarquest-extension/manifest.json", `"version": "${version}"`);
assertVersion("cloudflare-web/package.json", `"version": "${version}"`);
assertVersion("lunarquest-extension/popup.html", `v${version}`);
assert(
  read("src-tauri/src/lib.rs").includes('env!("CARGO_PKG_VERSION")'),
  'src-tauri/src/lib.rs must derive runtime version strings from env!("CARGO_PKG_VERSION"), not literals'
);
assert(
  !read("src-tauri/src/lib.rs").includes(`LunarQuest-Desktop-App/${version}`),
  "src-tauri/src/lib.rs must not hardcode the user-agent version"
);
assert(
  !/"version":\s*"v\d+\.\d+\.\d+"/.test(read("src-tauri/src/lib.rs")),
  "src-tauri/src/lib.rs must not hardcode the onboarding payload version"
);
const installSh = read("cloudflare-web/public/install.sh");
assert(
  installSh.includes("SHA256SUMS.txt") && installSh.includes("LunarQuest_"),
  "install.sh must resolve a published artifact from SHA256SUMS.txt"
);
assert(
  !/^VERSION="\d+\.\d+\.\d+"/m.test(installSh),
  "install.sh must not hardcode a version (resolve it from the manifest)"
);
const installPs1 = read("cloudflare-web/public/install.ps1");
assert(
  installPs1.includes("SHA256SUMS.txt") && installPs1.includes("LunarQuest_"),
  "install.ps1 must resolve a published artifact from SHA256SUMS.txt"
);
assert(
  !/^\$Version\s*=\s*"\d+\.\d+\.\d+"/m.test(installPs1),
  "install.ps1 must not hardcode a version (resolve it from the manifest)"
);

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

const stagedManifestPath = path.join(root, "cloudflare-web/sites/main/releases/SHA256SUMS.txt");
const hasStagedReleases = fs.existsSync(stagedManifestPath);
if (!sourceOnly && !hasStagedReleases) {
  console.warn(
    "note: release artifacts are not staged under sites/main/releases; skipping hosted-artifact " +
      "checks (these run inside the tag release job, which stages and verifies the installers)."
  );
}
if (!sourceOnly && hasStagedReleases) {
  const downloadsPage = "cloudflare-web/sites/main/downloads/index.html";
  const releasesDirectory = "cloudflare-web/sites/main/releases";
  const pageHtml = read(downloadsPage);
  const checksumText = read(`${releasesDirectory}/SHA256SUMS.txt`);

  // 1. Every checksum line must be well-formed, exist on disk, and match its file.
  const hostedArtifacts = [];
  for (const line of checksumText
    .split("\n")
    .map((entry) => entry.trim())
    .filter(Boolean)) {
    const match = line.match(/^([a-f0-9]{64})\s{2}(.+)$/);
    assert(Boolean(match), `invalid checksum line: ${line}`);
    if (!match) continue;
    const artifactPath = `${releasesDirectory}/${match[2]}`;
    assert(fs.existsSync(path.join(root, artifactPath)), `missing checksummed artifact ${artifactPath}`);
    if (fs.existsSync(path.join(root, artifactPath))) {
      assert(sha256(artifactPath) === match[1], `checksum mismatch for ${artifactPath}`);
    }
    hostedArtifacts.push(match[2]);
  }

  // 2. Zero dead release links: every /releases/ link on the page must exist on disk.
  const releaseLinks = [...pageHtml.matchAll(/href="\/releases\/([^"#?]+)"/g)].map((m) => m[1]);
  for (const name of releaseLinks) {
    if (name.includes("/")) continue;
    assert(
      fs.existsSync(path.join(root, releasesDirectory, name)),
      `downloads page links to a missing release artifact: ${name}`
    );
  }

  // 3. The page must describe the version actually hosted (honest, no fabricated build numbers).
  const hostedVersions = [
    ...new Set(
      checksumText
        .match(/LunarQuest[_-](\d+\.\d+\.\d+)/g)
        ?.map((entry) => entry.replace(/^LunarQuest[_-]/, "")) ?? []
    ),
  ].sort((a, b) => {
    const pa = a.split(".").map(Number);
    const pb = b.split(".").map(Number);
    return pa[0] - pb[0] || pa[1] - pb[1] || pa[2] - pb[2];
  });
  const latestHosted = hostedVersions.at(-1);
  assert(Boolean(latestHosted), "no hosted installer version found in SHA256SUMS.txt");
  if (latestHosted) {
    assertVersion(downloadsPage, `v${latestHosted}`);
    for (const artifact of hostedArtifacts.filter((name) => /\.(dmg|exe|msi|deb|rpm)$/.test(name) && name.includes(latestHosted))) {
      assertVersion(downloadsPage, artifact);
    }
    if (latestHosted !== version) {
      console.warn(
        `note: hosted installers are v${latestHosted}; source is v${version}. ` +
          "The downloads page shows the in-build state until CI publishes the new packages."
      );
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
  const jsAssets = assets.filter((asset) => asset.endsWith(".js"));
  assert(
    jsAssets.some((asset) =>
      read(`cloudflare-web/sites/main/${asset}`).includes(version)
    ),
    `Cloudflare landing bundle does not contain version ${version}; run pnpm cf:build`
  );
}

if (failures.length > 0) {
  console.error(`Version consistency failed for ${version}:`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`Version consistency verified: ${version}`);
