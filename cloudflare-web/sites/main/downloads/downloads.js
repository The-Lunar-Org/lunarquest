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
