const numberFormat = new Intl.NumberFormat("en-US");

// One canonical API/D1 deployment for the desktop app, main site, leaderboard, and admin.
// The same-origin deployment is kept only as a resilient fallback for GET reads.
const DEFAULT_API_ORIGIN = "https://lunarquest.pages.dev";

/**
 * Only a known-good API origin may be injected. Without this check, any script able to set
 * `window.LUNARQUEST_API_ORIGIN` could redirect leaderboard reads and the erasure request to an
 * attacker-controlled host (a token/identifier harvester).
 */
function resolveApiOrigin(candidate) {
  if (typeof candidate !== "string") return DEFAULT_API_ORIGIN;
  const raw = candidate.trim().replace(/\/+$/, "");
  if (!raw) return DEFAULT_API_ORIGIN;
  try {
    const url = new URL(raw);
    const isLocal =
      url.protocol === "http:" &&
      (url.hostname === "localhost" || url.hostname === "127.0.0.1") &&
      url.port === "8787";
    const isProduction =
      url.protocol === "https:" &&
      (url.hostname === "lunarquest.pages.dev" || url.hostname === "lunarquest-leaderboard.pages.dev");
    return isLocal || isProduction ? url.origin : DEFAULT_API_ORIGIN;
  } catch {
    return DEFAULT_API_ORIGIN;
  }
}

const CANONICAL_API_ORIGIN = resolveApiOrigin(window.LUNARQUEST_API_ORIGIN);

const elements = {
  headerStatus: document.getElementById("header-status"),
  headerStatusText: document.getElementById("header-status-text"),
  syncStatus: document.getElementById("sync-status"),
  syncMeta: document.getElementById("sync-meta"),
  refresh: document.getElementById("refresh-btn"),
  runners: document.getElementById("stat-runners"),
  quests: document.getElementById("stat-quests"),
  orbs: document.getElementById("stat-orbs"),
  hours: document.getElementById("stat-hours"),
  podium: document.getElementById("podium"),
  podiumNote: document.getElementById("podium-note"),
  ledgerState: document.getElementById("ledger-state"),
  ledgerCount: document.getElementById("ledger-count"),
  ledgerUpdated: document.getElementById("ledger-updated"),
  search: document.getElementById("search"),
  searchClear: document.getElementById("search-clear"),
  sort: document.getElementById("sort"),
  empty: document.getElementById("empty-state"),
  emptyKicker: document.getElementById("empty-kicker"),
  emptyTitle: document.getElementById("empty-title"),
  emptyCopy: document.getElementById("empty-copy"),
  emptyRefresh: document.getElementById("empty-refresh"),
  tableWrap: document.getElementById("table-wrap"),
  tableBody: document.getElementById("leaderboard-body"),
  schemaDialog: document.getElementById("schema-dialog"),
  eraseDialog: document.getElementById("erase-dialog"),
  eraseForm: document.getElementById("erase-form"),
  deviceId: document.getElementById("device-id"),
  erasureToken: document.getElementById("erasure-token"),
  eraseSubmit: document.getElementById("erase-submit"),
  eraseStatus: document.getElementById("erase-status"),
};

const state = {
  status: "loading",
  users: [],
  stats: null,
  query: "",
  os: "all",
  window: "all",
  sort: "orbs",
  loading: false,
};

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function formatNumber(value) {
  return numberFormat.format(Number(value) || 0);
}

function formatHours(minutes) {
  const total = Number(minutes) || 0;
  return `${Math.floor(total / 60)}h ${String(total % 60).padStart(2, "0")}m`;
}

function osKey(platform) {
  const value = String(platform || "").toLowerCase();
  if (value.includes("mac") || value.includes("darwin")) return "macos";
  if (value.includes("win")) return "windows";
  if (value.includes("linux")) return "linux";
  return "other";
}

function osLabel(platform) {
  const key = osKey(platform);
  if (key === "macos") return "macOS";
  if (key === "windows") return "Windows";
  if (key === "linux") return "Linux";
  return "Desktop";
}

function osIconId(platform) {
  const key = osKey(platform);
  if (key === "macos") return "#i-mac";
  if (key === "windows") return "#i-win";
  if (key === "linux") return "#i-linux";
  return "#i-shield";
}

function initials(value) {
  return String(value || "LQ")
    .replace(/[^a-z0-9]/gi, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "LQ";
}

function icon(id) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", id);
  svg.append(use);
  return svg;
}

function statusLabel(status) {
  if (status === "live") return "Live";
  if (status === "in_build") return "In build";
  if (status === "offline") return "Edge offline";
  return "Connecting";
}

function metricStateLabel(status) {
  if (status === "offline") return "Edge offline / retry available";
  if (status === "live") return "Live edge totals";
  return "Awaiting opt-in sync";
}

function setStatus(status) {
  state.status = status;
  const label = statusLabel(status);
  elements.headerStatus.dataset.state = status;
  elements.headerStatusText.textContent = `Edge ledger / ${label}`;
  elements.ledgerState.dataset.state = status;
  const ledgerText = elements.ledgerState.querySelector("span:last-child");
  if (ledgerText) ledgerText.textContent = label;
  elements.syncStatus.textContent =
    status === "offline" ? "Edge response unavailable" : status === "live" ? "Live edge ledger" : status === "in_build" ? "Awaiting opt-in sync" : "Connecting to edge";
  const metricLabel = metricStateLabel(status);
  document.querySelectorAll(".metric-state").forEach((node) => {
    node.textContent = metricLabel;
  });
  document.querySelectorAll(".lb-metric-foot .status-dot").forEach((dot) => {
    dot.style.background = status === "offline" ? "transparent" : "";
    dot.style.border = status === "offline" ? "1px solid var(--label)" : "";
    dot.style.boxShadow = status === "offline" ? "none" : "";
  });
}

function animateValue(element, value) {
  if (value === null || value === undefined) {
    element.textContent = "—";
    return;
  }
  const target = Number(value) || 0;
  if (reducedMotion) {
    element.textContent = numberFormat.format(target);
    return;
  }
  const start = performance.now();
  const duration = 620;
  const frame = (now) => {
    const progress = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - progress, 4);
    element.textContent = numberFormat.format(Math.round(target * eased));
    if (progress < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function setStats(stats) {
  state.stats = stats;
  animateValue(elements.runners, stats?.totalUsers ?? 0);
  animateValue(elements.quests, stats?.totalQuests ?? 0);
  animateValue(elements.orbs, stats?.totalOrbs ?? 0);
  animateValue(elements.hours, stats?.totalHours ?? 0);
}

function clearStats() {
  [elements.runners, elements.quests, elements.orbs, elements.hours].forEach((node) => {
    node.textContent = "—";
  });
}

function sortRows(rows) {
  const copy = [...rows];
  copy.sort((a, b) => {
    if (state.sort === "quests") {
      return Number(b.total_quests || 0) - Number(a.total_quests || 0) || Number(b.total_orbs || 0) - Number(a.total_orbs || 0);
    }
    if (state.sort === "minutes") {
      return Number(b.total_minutes || 0) - Number(a.total_minutes || 0) || Number(b.total_quests || 0) - Number(a.total_quests || 0);
    }
    return Number(b.total_orbs || 0) - Number(a.total_orbs || 0) || Number(b.total_quests || 0) - Number(a.total_quests || 0);
  });
  return copy;
}

function filteredRows() {
  const query = state.query.toLowerCase();
  return sortRows(
    state.users.filter((user) => {
      if (state.os !== "all" && osKey(user.platform) !== state.os) return false;
      if (!query) return true;
      return [user.display_name, user.favorite_game, user.platform]
        .some((value) => String(value || "").toLowerCase().includes(query));
    })
  );
}

function podiumCard(user, rank) {
  const article = document.createElement("article");
  article.className = "lb-podium-card";
  article.dataset.rank = String(rank);

  const top = document.createElement("div");
  top.className = "lb-podium-top";
  const badge = document.createElement("span");
  badge.className = "lb-rank-badge";
  badge.textContent = `#${String(rank).padStart(2, "0")}`;
  const slot = document.createElement("span");
  slot.className = "lb-slot-state";
  slot.textContent = user ? "Verified" : "Open slot";
  top.append(badge, slot);

  const name = document.createElement("div");
  name.className = "lb-podium-name";
  name.textContent = user ? user.display_name : "Awaiting verified runner";

  const platform = document.createElement("div");
  platform.className = "lb-podium-platform";
  platform.append(icon(user ? osIconId(user.platform) : "#i-shield"));
  const platformText = document.createElement("span");
  platformText.textContent = user ? osLabel(user.platform) : "No opt-in record";
  platform.append(platformText);

  const stats = document.createElement("div");
  stats.className = "lb-podium-stats";
  const orbStat = document.createElement("div");
  const orbValue = document.createElement("strong");
  orbValue.textContent = user ? formatNumber(user.total_orbs) : "—";
  const orbLabel = document.createElement("span");
  orbLabel.textContent = "Orbs";
  orbStat.append(orbValue, orbLabel);
  const dayStat = document.createElement("div");
  const dayValue = document.createElement("strong");
  dayValue.textContent = user ? formatNumber(user.active_days) : "—";
  const dayLabel = document.createElement("span");
  dayLabel.textContent = "Active days";
  dayStat.append(dayValue, dayLabel);
  stats.append(orbStat, dayStat);

  article.append(top, name, platform, stats);
  return article;
}

function renderPodium(rows) {
  elements.podium.replaceChildren();
  for (let index = 0; index < 3; index += 1) {
    elements.podium.append(podiumCard(rows[index], index + 1));
  }
  const windowLabel = state.window === "all" ? "All-time" : state.window === "30d" ? "Last 30 days" : "Last 7 days";
  elements.podiumNote.textContent = `${windowLabel} / ${rows.length} verified record${rows.length === 1 ? "" : "s"}`;
}

function tableRow(user, rank) {
  const row = document.createElement("tr");

  const rankCell = document.createElement("td");
  const rankBadge = document.createElement("span");
  rankBadge.className = "rank-badge";
  rankBadge.textContent = String(rank).padStart(2, "0");
  rankCell.append(rankBadge);

  const runnerCell = document.createElement("td");
  const runner = document.createElement("div");
  runner.className = "table-runner";
  const mark = document.createElement("span");
  mark.className = "runner-mark";
  mark.textContent = initials(user.display_name);
  const copy = document.createElement("span");
  copy.className = "runner-copy";
  const name = document.createElement("strong");
  name.textContent = user.display_name || "Verified runner";
  const game = document.createElement("span");
  game.textContent = user.favorite_game || "General quests";
  copy.append(name, game);
  runner.append(mark, copy);
  runnerCell.append(runner);

  const platformCell = document.createElement("td");
  const platform = document.createElement("span");
  platform.className = "platform-cell";
  platform.append(icon(osIconId(user.platform)));
  const platformText = document.createElement("span");
  platformText.textContent = osLabel(user.platform);
  platform.append(platformText);
  platformCell.append(platform);

  const questsCell = document.createElement("td");
  questsCell.className = "num";
  questsCell.textContent = formatNumber(user.total_quests);

  const orbsCell = document.createElement("td");
  orbsCell.className = "num";
  orbsCell.textContent = formatNumber(user.total_orbs);

  const hoursCell = document.createElement("td");
  hoursCell.className = "num";
  hoursCell.textContent = formatHours(user.total_minutes);

  const daysCell = document.createElement("td");
  daysCell.className = "num";
  daysCell.textContent = formatNumber(user.active_days);

  row.append(rankCell, runnerCell, platformCell, questsCell, orbsCell, hoursCell, daysCell);
  return row;
}

function renderRows(rows) {
  elements.tableBody.replaceChildren();
  const hasRows = rows.length > 0;
  elements.tableWrap.hidden = !hasRows;
  elements.empty.hidden = hasRows;
  elements.ledgerCount.textContent = `${rows.length} verified record${rows.length === 1 ? "" : "s"}`;

  if (hasRows) {
    rows.forEach((user, index) => {
      elements.tableBody.append(tableRow(user, index + 1));
    });
    return;
  }

  const filtered = Boolean(state.query) || state.os !== "all";
  if (state.status === "offline") {
    elements.emptyKicker.textContent = "Edge offline / no cached fallback";
    elements.emptyTitle.textContent = "The live ledger is unreachable.";
    elements.emptyCopy.textContent = "The page does not substitute cached or synthetic rows. Retry when the edge response is available.";
  } else if (filtered && state.users.length > 0) {
    elements.emptyKicker.textContent = "Filtered view / zero matches";
    elements.emptyTitle.textContent = "No matching verified runners.";
    elements.emptyCopy.textContent = "Clear the search or platform filters to return to the live ledger.";
  } else {
    elements.emptyKicker.textContent = "Edge ingestion / awaiting sync";
    elements.emptyTitle.textContent = "The first verified record opens the board.";
    elements.emptyCopy.textContent = "No opt-in completions have reached the public edge ledger yet. Nothing is seeded or substituted. Install the companion, opt in from Settings, and the first real entry appears here.";
  }
}

function render() {
  const rows = filteredRows();
  renderPodium(rows);
  renderRows(rows);
}

async function fetchJsonOnce(url, options) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(url, {
      credentials: "same-origin",
      cache: "no-store",
      ...options,
      headers: {
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(payload?.error || `HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return payload;
  } finally {
    window.clearTimeout(timeout);
  }
}

async function fetchJson(path, options = {}) {
  if (/^https?:\/\//i.test(path)) return fetchJsonOnce(path, options);
  const method = String(options.method || "GET").toUpperCase();

  if (method !== "GET") {
    // Mutations hit the canonical origin once. Only retry same-origin when we never got an
    // HTTP response, so a delete is never double-submitted.
    try {
      return await fetchJsonOnce(`${CANONICAL_API_ORIGIN}${path}`, options);
    } catch (error) {
      if (error.status) throw error;
      return fetchJsonOnce(path, options);
    }
  }

  const candidates = [`${CANONICAL_API_ORIGIN}${path}`, path];
  let lastError;
  for (const url of candidates) {
    try {
      return await fetchJsonOnce(url, options);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

async function loadLeaderboard() {
  const payload = await fetchJson(`/api/v2/leaderboard?limit=50&window=${encodeURIComponent(state.window)}`);
  if (!payload?.success || !Array.isArray(payload.users)) throw new Error("Invalid leaderboard response");
  state.users = payload.users;
  render();
  elements.ledgerUpdated.textContent = `Synced ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} / ${state.window === "all" ? "all-time" : state.window}`;
}

async function load() {
  if (state.loading) return;
  state.loading = true;
  elements.refresh.disabled = true;
  elements.emptyRefresh.disabled = true;
  setStatus("loading");
  try {
    const [statsPayload] = await Promise.all([
      fetchJson("/api/v2/stats"),
      loadLeaderboard(),
    ]);
    if (!statsPayload?.success || !statsPayload.stats) throw new Error("Invalid stats response");
    setStatus(statsPayload.leaderboardStatus === "live" ? "live" : "in_build");
    setStats(statsPayload.stats);
    elements.syncMeta.textContent = `Synced ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} / D1 edge`;
  } catch {
    setStatus("offline");
    clearStats();
    state.users = [];
    render();
    elements.syncMeta.textContent = "Awaiting edge response";
    elements.ledgerUpdated.textContent = "Edge response unavailable";
  } finally {
    state.loading = false;
    elements.refresh.disabled = false;
    elements.emptyRefresh.disabled = false;
  }
}

async function loadWindow(windowValue) {
  if (state.loading) return;
  state.window = windowValue;
  document.querySelectorAll("[data-window]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.window === state.window));
  });
  state.loading = true;
  elements.refresh.disabled = true;
  try {
    await loadLeaderboard();
  } catch {
    setStatus("offline");
    state.users = [];
    render();
    elements.ledgerUpdated.textContent = "Edge response unavailable";
  } finally {
    state.loading = false;
    elements.refresh.disabled = false;
  }
}

elements.refresh.addEventListener("click", () => void load());
elements.emptyRefresh.addEventListener("click", () => void load());
elements.search.addEventListener("input", (event) => {
  state.query = event.target.value.trim();
  elements.searchClear.hidden = !state.query;
  render();
});
elements.searchClear.addEventListener("click", () => {
  elements.search.value = "";
  state.query = "";
  elements.searchClear.hidden = true;
  elements.search.focus();
  render();
});
elements.sort.addEventListener("change", (event) => {
  state.sort = event.target.value;
  render();
});
document.querySelectorAll("[data-os]").forEach((button) => {
  button.addEventListener("click", () => {
    state.os = button.dataset.os;
    document.querySelectorAll("[data-os]").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
    render();
  });
});
document.querySelectorAll("[data-window]").forEach((button) => {
  button.addEventListener("click", () => void loadWindow(button.dataset.window));
});

function openDialog(dialog) {
  if (!dialog) return;
  if (!dialog.open) {
    dialog._returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
  }
}

document.getElementById("open-schema").addEventListener("click", () => openDialog(elements.schemaDialog));
document.getElementById("open-erase").addEventListener("click", () => openDialog(elements.eraseDialog));
document.getElementById("privacy-erase").addEventListener("click", () => openDialog(elements.eraseDialog));
document.getElementById("footer-erase").addEventListener("click", () => openDialog(elements.eraseDialog));
document.querySelectorAll("[data-close-dialog]").forEach((button) => {
  button.addEventListener("click", () => {
    const dialog = document.getElementById(button.dataset.closeDialog);
    if (dialog?.open) dialog.close();
  });
});
[elements.schemaDialog, elements.eraseDialog].forEach((dialog) => {
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  // WCAG 2.4.3: return focus to the exact trigger when the dialog closes.
  dialog.addEventListener("close", () => {
    const target = dialog._returnFocus;
    dialog._returnFocus = null;
    if (target && target.isConnected) target.focus();
  });
});

elements.eraseForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const deviceId = elements.deviceId.value.trim();
  const erasureToken = elements.erasureToken.value.trim();
  if (deviceId.length < 16 || erasureToken.length < 16) {
    elements.eraseStatus.textContent = "Enter both the device identifier and erasure token from the app.";
    return;
  }
  elements.eraseSubmit.disabled = true;
  elements.eraseSubmit.textContent = "Erasing";
  elements.eraseStatus.textContent = "Submitting device-bound erasure";
  try {
    const payload = await fetchJson("/api/user/delete", {
      method: "POST",
      body: JSON.stringify({ deviceId, erasureToken }),
    });
    if (!payload?.success) throw new Error(payload?.error || "Erasure failed.");
    elements.eraseStatus.textContent = "Public record erased. Neither credential was stored on this page.";
    elements.deviceId.value = "";
    elements.erasureToken.value = "";
    await load();
  } catch (error) {
    elements.eraseStatus.textContent = error.message || "No public record matched that identifier.";
  } finally {
    elements.eraseSubmit.disabled = false;
    elements.eraseSubmit.textContent = "Erase public record";
  }
});

document.querySelectorAll("[data-spotlight]").forEach((surface) => {
  surface.addEventListener("pointermove", (event) => {
    const rect = surface.getBoundingClientRect();
    surface.style.setProperty("--mx", `${event.clientX - rect.left}px`);
    surface.style.setProperty("--my", `${event.clientY - rect.top}px`);
  });
});

load();
