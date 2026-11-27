function detectPlatform() {
  const userAgent = navigator.userAgent.toLowerCase();
  if (/android|iphone|ipad|ipod/.test(userAgent)) return "unknown";
  const hint = navigator.userAgentData?.platform?.toLowerCase() || navigator.platform?.toLowerCase() || "";
  if (hint.includes("mac") || userAgent.includes("mac os")) return "macos";
  if (hint.includes("win") || userAgent.includes("windows")) return "windows";
  if (hint.includes("linux") || userAgent.includes("linux")) return "linux";
  return "unknown";
}

const labels = {
  macos: "macOS detected",
  windows: "Windows detected",
  linux: "Linux detected",
  unknown: "Platform not detected",
  darwin: "macOS detected",
};

const platform = detectPlatform();
const label = document.getElementById("detected-label");
const detected = document.getElementById("detected");

if (label) {
  label.textContent = platform === "unknown"
    ? labels.unknown
    : `${labels[platform]} / choose a build below`;
}

if (platform !== "unknown") {
  const card = document.querySelector(`[data-platform="${platform}"]`);
  const tag = card?.querySelector(".match-tag");
  card?.classList.add("is-detected");
  if (tag) tag.hidden = false;
  detected?.classList.add("is-active");
}

// Local SHA-256 verifier. The bytes stay in the browser: Web Crypto hashes the selected file,
// then the result is compared with the published manifest. Nothing is uploaded.
const verifyInput = document.getElementById("verify-file");
const verifyResult = document.getElementById("verify-result");
const verifyHash = document.getElementById("verify-hash");

function setVerifyState(state, label) {
  if (verifyResult) verifyResult.setAttribute("data-state", state);
  const stateLabel = verifyResult?.querySelector(".verify-state");
  if (stateLabel) stateLabel.textContent = label;
}

function toHex(buffer) {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

if (verifyInput) {
  verifyInput.addEventListener("change", async () => {
    const file = verifyInput.files?.[0];
    if (!file) return;
    if (!window.crypto?.subtle) {
      setVerifyState("idle", "Web Crypto unavailable");
      return;
    }

    setVerifyState("hashing", "Hashing");
    if (verifyHash) verifyHash.textContent = file.name;

    try {
      const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
      const hex = toHex(digest);
      if (verifyHash) verifyHash.textContent = hex;

      let manifest = "";
      try {
        const response = await fetch("/releases/SHA256SUMS.txt", { cache: "no-store" });
        if (response.ok) manifest = await response.text();
      } catch {
        // Offline: still show the locally computed digest.
      }

      const expected = manifest
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => line.split(/\s+/))
        .find((parts) => parts.length >= 2 && parts[parts.length - 1] === file.name);

      if (!expected) {
        setVerifyState("unknown", "Digest computed / not in manifest");
      } else if (expected[0].toLowerCase() === hex) {
        setVerifyState("match", "Match");
      } else {
        setVerifyState("mismatch", "Mismatch");
      }
    } catch {
      setVerifyState("idle", "Could not hash this file");
    }
  });
}

// One-command macOS installer. The command uses curl, so the downloaded app is never quarantined.
const copyInstall = document.querySelector("[data-copy-install]");
if (copyInstall) {
  copyInstall.addEventListener("click", async () => {
    const command = document.getElementById("gatekeeper-command")?.textContent?.trim() || "";
    if (!command) return;
    try {
      await navigator.clipboard.writeText(command);
      copyInstall.textContent = "Copied";
      window.setTimeout(() => {
        copyInstall.textContent = "Copy command";
      }, 1800);
    } catch {
      copyInstall.textContent = "Select and copy";
    }
  });
}
