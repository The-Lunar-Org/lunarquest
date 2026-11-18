(() => {
  "use strict";

  const BASE = "/releases";
  const CURRENT = "1.7.3";
  const FALLBACK = "1.7.3";
  const SPECS = [
    { id: "macos-arm64", platform: "macos", label: "macOS Apple Silicon", detail: "DMG / aarch64", suffixes: ["aarch64.dmg", "arm64.dmg", "macos.dmg"], primary: true },
    { id: "macos-universal", platform: "macos", label: "macOS Universal", detail: "DMG / x86_64 + arm64", suffixes: ["universal.dmg", "x64.dmg", "x86_64.dmg"], primary: false },
    { id: "windows-exe", platform: "windows", label: "Windows x64 Setup", detail: "EXE / NSIS", suffixes: ["x64-setup.exe", "x86_64-setup.exe"], primary: true },
    { id: "windows-msi", platform: "windows", label: "Windows x64 MSI", detail: "MSI / managed deployment", suffixes: ["x64_en-US.msi", "x64.msi", "en-US.msi"], primary: false },
    { id: "linux-deb", platform: "linux", label: "Linux x64 DEB", detail: "DEB / Debian + Ubuntu", suffixes: ["amd64.deb", "x86_64.deb"], primary: true },
    { id: "linux-rpm", platform: "linux", label: "Linux x64 RPM", detail: "RPM / Fedora + RHEL", suffixes: ["x86_64.rpm", "amd64.rpm"], primary: false },
    { id: "linux-appimage", platform: "linux", label: "Linux x64 AppImage", detail: "AppImage / portable", suffixes: ["x86_64.AppImage", "amd64.AppImage", "x86_64.appimage"], primary: false },
  ];
  const ICONS = {
    macos: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M15.2 7.1c1.3 0 2.3.7 2.9 1.5-.1.1-1.8 1-1.8 3 0 2.4 2.1 3.2 2.2 3.2-.1.2-.4 1.3-1.2 2.4-.8 1-1.6 2-2.8 2-1.1 0-1.5-.6-2.7-.6s-1.7.6-2.7.6c-1.2 0-2.1-1.1-2.9-2.1-1.7-2.4-3-6.2-1.2-8.9.9-1.3 2.3-2.1 3.5-2.1 1.1 0 2 .7 2.7.7.7 0 1.9-.8 3.2-.8.5 0 2 .1 3 1.1Z" fill="currentColor"/><path d="M13.4 5.7c.5-.6.9-1.4.8-2.2-.8 0-1.7.5-2.3 1.2-.5.6-.9 1.4-.8 2.2.9.1 1.7-.5 2.3-1.2Z" fill="currentColor"/></svg>',
    windows: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M3.5 5.8 10.6 4.8v6.1H3.5V5.8Z" fill="currentColor"/><path d="M11.5 4.7 20.5 3.6v7.3h-9V4.7Z" fill="currentColor"/><path d="M3.5 11.8h7.1v6.1L3.5 16.9v-5.1Z" fill="currentColor"/><path d="M11.5 11.8h9v7.3l-9-1.1v-6.2Z" fill="currentColor"/></svg>',
    linux: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true"><rect x="3" y="4.5" width="18" height="15" rx="2" stroke="currentColor" stroke-width="1.5"/><path d="m6.4 9 2.4 2.3-2.4 2.3M11.2 14h5.3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };
  const esc = (value) => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const parts = (value) => value.split(".").map((part) => parseInt(part, 10) || 0);
  const compare = (a, b) => { const x = parts(a); const y = parts(b); for (let i = 0; i < 3; i += 1) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
  const fileVersion = (name) => (name.match(/LunarQuest[_-](\d+\.\d+\.\d+)/i) || [])[1] || null;
  const fmt = (bytes) => { if (!bytes) return "SIZE PENDING"; if (bytes < 1024) return `${bytes} B`; if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`; return `${(bytes / 1048576).toFixed(1)} MB`; };
  const exact = (bytes) => bytes ? `${bytes.toLocaleString()} B` : "Unavailable";
  const candidate = (version, suffix) => suffix.endsWith(".rpm") ? [`LunarQuest-${version}-1.${suffix}`, `LunarQuest_${version}_${suffix}`] : [`LunarQuest_${version}_${suffix}`];
  const parseSums = (text) => { const map = new Map(); for (const line of text.split(/\r?\n/)) { const m = line.trim().match(/^([a-f0-9]{64})\s+(.+)$/i); if (m) map.set(m[2].trim(), m[1].toLowerCase()); } return map; };
  const latestSum = (sums, suffixes) => [...sums.keys()].filter((name) => suffixes.some((suffix) => name.endsWith(suffix))).map((name) => ({ name, version: fileVersion(name) })).filter((item) => item.version).sort((a, b) => compare(b.version, a.version))[0] || null;
  const manifestCandidate = (manifest, suffix) => { if (!manifest || !manifest.platforms) return null; for (const item of Object.values(manifest.platforms)) { const name = (item && item.url ? item.url.split("/").pop() : "") || ""; if (name.endsWith(suffix)) return name; } return null; };

  async function probe(name) {
    try {
      const response = await fetch(`${BASE}/${encodeURIComponent(name)}`, { method: "HEAD", cache: "no-store" });
      const type = (response.headers.get("content-type") || "").toLowerCase();
      const header = response.headers.get("content-length");
      const length = header ? Number(header) : null;
      return { available: response.ok && !type.includes("text/html") && (length === null || length >= 100000), size: length && length > 0 ? length : null };
    } catch {
      return { available: false, size: null };
    }
  }

  async function resolve(manifest, sums, version) {
    const rows = [];
    for (const spec of SPECS) {
      const names = [];
      for (const suffix of spec.suffixes) names.push(...candidate(version, suffix));
      for (const suffix of spec.suffixes) {
        const latest = latestSum(sums, [suffix]);
        if (latest) names.push(latest.name);
        const fromManifest = manifestCandidate(manifest, suffix);
        if (fromManifest) names.push(fromManifest);
      }
      let found = null;
      for (const name of [...new Set(names)]) {
        const result = await probe(name);
        if (result.available) {
          const artifactVersion = fileVersion(name) || version;
          found = { ...spec, fileName: name, version: artifactVersion, size: result.size, sha256: sums.get(name) || null, available: true, fallback: compare(artifactVersion, version) < 0, href: `${BASE}/${encodeURIComponent(name)}` };
          break;
        }
      }
      if (!found) {
        const name = candidate(version, spec.suffixes[0])[0];
        found = { ...spec, fileName: name, version, size: null, sha256: sums.get(name) || null, available: false, fallback: false, href: `${BASE}/${encodeURIComponent(name)}` };
      }
      rows.push(found);
    }
    return rows;
  }

  function detectPlatform() {
    const ua = navigator.userAgent.toLowerCase();
    if (/android|iphone|ipad|ipod/.test(ua)) return "unknown";
    const hint = (navigator.userAgentData && navigator.userAgentData.platform ? navigator.userAgentData.platform : navigator.platform || "").toLowerCase();
    if (hint.includes("mac") || ua.includes("mac os")) return "macos";
    if (hint.includes("win") || ua.includes("windows")) return "windows";
    if (hint.includes("linux") || ua.includes("linux")) return "linux";
    return "unknown";
  }

  function primaryCard(rows, platform) {
    const target = platform === "unknown" ? "macos" : platform;
    const row = rows.find((item) => item.primary && item.platform === target) || rows.find((item) => item.platform === target);
    const label = target === "macos" ? "macOS" : target === "windows" ? "Windows" : "Linux";
    const card = document.getElementById("primary-card");
    if (!card || !row) return;
    card.innerHTML = `<div class="dl-primary-grid"><div class="dl-primary-platform"><span class="dl-primary-icon">${ICONS[target]}</span><div class="dl-primary-copy"><strong>Download for ${label}</strong><code>${esc(row.fileName)}</code></div></div><div class="dl-primary-facts"><div><span>Size</span><strong>${fmt(row.size)}</strong></div><div><span>Exact bytes</span><strong>${exact(row.size)}</strong></div><div><span>Build</span><strong>v${esc(row.version)}</strong></div><div><span>Hash</span><strong>${row.sha256 ? "PUBLISHED" : "PENDING"}</strong></div></div><div class="dl-primary-actions"><a class="dl-button primary" href="${row.available ? esc(row.href) : "#"}" ${row.available ? "download" : 'aria-disabled="true"'} data-primary-download>${row.available ? "Download installer" : "Build pending"}</a><a class="dl-button" href="/releases/SHA256SUMS.txt">SHA256SUMS.txt</a></div></div>`;
    const link = card.querySelector("[data-primary-download]");
    if (!row.available && link) link.addEventListener("click", (event) => event.preventDefault());
  }

  function renderRows(rows) {
    const target = document.getElementById("artifact-rows");
    if (!target) return;
    target.innerHTML = rows.map((row) => `<div class="dl-matrix-row ${row.available ? "" : "unavailable"}"><div class="dl-platform">${ICONS[row.platform]}<span class="dl-platform-copy"><strong>${esc(row.label)}</strong><small>${esc(row.detail)}</small></span></div><div class="dl-file"><code>${esc(row.fileName)}</code><span>${row.fallback ? `FALLBACK v${esc(row.version)}` : row.available ? "PUBLISHED" : "BUILD PENDING"}</span></div><div class="dl-size"><strong>${fmt(row.size)}</strong><small>${exact(row.size)}</small></div><button type="button" class="dl-hash" ${row.sha256 ? "" : "disabled"} data-hash="${row.id}" aria-label="${row.sha256 ? "Copy SHA-256" : "Hash pending"}"><code>${row.sha256 ? `${row.sha256.slice(0, 10)}...${row.sha256.slice(-6)}` : "HASH PENDING"}</code></button><button type="button" class="dl-action" ${row.available ? "" : "disabled"} data-download="${esc(row.href)}">${row.available ? "Download" : "Unavailable"}</button></div>`).join("");
    target.querySelectorAll("[data-hash]").forEach((button) => {
      const row = rows.find((item) => item.id === button.dataset.hash);
      button.addEventListener("click", async () => {
        if (!row || !row.sha256) return;
        try {
          await navigator.clipboard.writeText(row.sha256);
          button.classList.add("is-copied");
          button.querySelector("code").textContent = "COPIED";
          setTimeout(() => { button.classList.remove("is-copied"); button.querySelector("code").textContent = `${row.sha256.slice(0, 10)}...${row.sha256.slice(-6)}`; }, 1600);
        } catch { /* Manual copy remains available. */ }
      });
    });
    target.querySelectorAll("[data-download]").forEach((button) => {
      button.addEventListener("click", () => {
        const anchor = document.createElement("a");
        anchor.href = button.dataset.download;
        anchor.download = "";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      });
    });
    document.getElementById("artifact-count").textContent = `${rows.length} ARTIFACTS`;
    const total = rows.every((row) => row.size) ? rows.reduce((sum, row) => sum + row.size, 0) : null;
    document.getElementById("artifact-total").textContent = total ? `${fmt(total)} TOTAL` : "SIZE PENDING";
  }

  async function boot() {
    const platform = detectPlatform();
    document.getElementById("detected-copy").textContent = platform === "unknown" ? "Choose a platform below" : `${platform === "macos" ? "macOS" : platform === "windows" ? "Windows" : "Linux"} detected / choose another target`;
    let manifest = null;
    let sums = new Map();
    try {
      const [manifestResponse, sumsResponse] = await Promise.all([
        fetch(`${BASE}/manifest.json`, { cache: "no-store" }),
        fetch(`${BASE}/SHA256SUMS.txt`, { cache: "no-store" }),
      ]);
      if (manifestResponse.ok) manifest = await manifestResponse.json();
      if (sumsResponse.ok) sums = parseSums(await sumsResponse.text());
    } catch { /* Fall back to current version and unavailable rows. */ }
    const versions = [CURRENT, FALLBACK, manifest && manifest.version ? (String(manifest.version).match(/\d+\.\d+\.\d+/) || [])[0] : null].filter(Boolean);
    const version = versions.sort(compare).at(-1) || FALLBACK;
    document.getElementById("channel-version").textContent = `v${version}`;
    document.getElementById("primary-version").textContent = `v${version}`;
    const rows = await resolve(manifest, sums, version);
    primaryCard(rows, platform);
    renderRows(rows);
  }

  document.querySelectorAll("[data-copy]").forEach((button) => {
    button.addEventListener("click", async () => {
      const target = document.getElementById(button.dataset.copy);
      if (!target) return;
      try {
        await navigator.clipboard.writeText(target.textContent || "");
        button.textContent = "Copied";
        setTimeout(() => { button.textContent = "Copy"; }, 1600);
      } catch { /* Manual copy remains available. */ }
    });
  });

  boot();
})();
