if ("scrollRestoration" in history) history.scrollRestoration = "manual";

const formatNumber = new Intl.NumberFormat("en-US");

const elements = {
  loginView: document.getElementById("login-view"),
  dashboard: document.getElementById("dashboard"),
  headerState: document.getElementById("header-state"),
  loginForm: document.getElementById("login-form"),
  password: document.getElementById("password"),
  loginBtn: document.getElementById("login-btn"),
  loginStatus: document.getElementById("login-status"),
  logout: document.getElementById("logout-btn"),
  refresh: document.getElementById("refresh-btn"),
  paletteOpen: document.getElementById("palette-open"),
  paletteTrigger: document.getElementById("palette-trigger"),
  sectionKicker: document.getElementById("section-kicker"),
  sectionTitle: document.getElementById("section-title"),
  sectionDesc: document.getElementById("section-desc"),
  panels: [...document.querySelectorAll("[data-panel]")],
  navItems: [...document.querySelectorAll("[data-section]")],
  statUsers: document.getElementById("stat-users"),
  statQuests: document.getElementById("stat-quests"),
  statOrbs: document.getElementById("stat-orbs"),
  statHours: document.getElementById("stat-hours"),
  healthStatus: document.getElementById("health-status"),
  healthLatency: document.getElementById("health-latency"),
  healthRows: document.getElementById("health-rows"),
  healthSupport: document.getElementById("health-support"),
  healthBanned: document.getElementById("health-banned"),
  healthSync: document.getElementById("health-sync"),
  railStatus: document.getElementById("rail-status"),
  railLatency: document.getElementById("rail-latency"),
  releaseAppSummary: document.getElementById("release-app-summary"),
  releaseInstallerSummary: document.getElementById("release-installer-summary"),
  releaseLedgerSummary: document.getElementById("release-ledger-summary"),
  releaseCatalogSummary: document.getElementById("release-catalog-summary"),
  releaseChannelPill: document.getElementById("release-channel-pill"),
  ledgerControlState: document.getElementById("ledger-control-state"),
  stateButtons: [...document.querySelectorAll("[data-state]")],
  stateNote: document.getElementById("state-note"),
  supportPreview: document.getElementById("support-preview"),
  moderationPreview: document.getElementById("moderation-preview"),
  supportBody: document.getElementById("support-body"),
  supportCount: document.getElementById("support-count"),
  supportSync: document.getElementById("support-sync"),
  supportSearch: document.getElementById("support-search"),
  supportSelectAll: document.getElementById("support-select-all"),
  supportResolveSelected: document.getElementById("support-resolve-selected"),
  supportDeleteSelected: document.getElementById("support-delete-selected"),
  moderationBody: document.getElementById("moderation-body"),
  moderationCount: document.getElementById("moderation-count"),
  moderationRefresh: document.getElementById("moderation-refresh"),
  riskRefresh: document.getElementById("risk-refresh"),
  catalogCount: document.getElementById("catalog-count"),
  catalogVerified: document.getElementById("catalog-verified"),
  catalogList: document.getElementById("catalog-list"),
  catalogVerify: document.getElementById("catalog-verify"),
  releaseForm: document.getElementById("release-form"),
  releaseApp: document.getElementById("release-app"),
  releaseInstaller: document.getElementById("release-installer"),
  releaseChannel: document.getElementById("release-channel"),
  releaseSave: document.getElementById("release-save"),
  releaseStatus: document.getElementById("release-status"),
  footerState: document.getElementById("footer-state"),
  footerSync: document.getElementById("footer-sync"),
  paletteDialog: document.getElementById("palette-dialog"),
  paletteInput: document.getElementById("palette-input"),
  paletteList: document.getElementById("palette-list"),
  supportDialog: document.getElementById("support-dialog"),
  supportDialogTitle: document.getElementById("support-dialog-title"),
  supportDetail: document.getElementById("support-detail"),
  supportDetailTriaged: document.getElementById("support-detail-triaged"),
  supportDetailResolved: document.getElementById("support-detail-resolved"),
  confirmDialog: document.getElementById("confirm-dialog"),
  confirmTitle: document.getElementById("confirm-title"),
  confirmCopy: document.getElementById("confirm-copy"),
  confirmWarning: document.getElementById("confirm-warning"),
  confirmAction: document.getElementById("confirm-action"),
  exportJson: document.getElementById("export-json"),
  exportCsv: document.getElementById("export-csv"),
};

const state = {
  section: "overview",
  data: null,
  support: [],
  supportCounts: {},
  supportFilter: "open",
  supportQuery: "",
  selectedSupport: new Set(),
  supportDetail: null,
  health: null,
  catalog: null,
  release: null,
  confirmAction: null,
  paletteIndex: 0,
  paletteActions: [],
  loading: false,
  toastTimer: null,
};

const sectionCopy = {
  overview: ["Overview", "Mission Overview", "Real-time edge telemetry, verification state, and emergency controls."],
  members: ["Members & Telemetry", "Member Directory", "Searchable, sortable member ledger backed by indexed D1 queries. Plaintext IPs are never stored."],
  abuse: ["Abuse & Enforcement", "Bans & Protection", "Permanent, timed, and silent shadow bans plus handle filters. Timed bans lift automatically."],
  audit: ["Audit Log", "Immutable Audit Trail", "Append-only record of logins, lockouts, bans, score resets, and emergency toggles."],
  support: ["Support Desk", "Triage Queue", "Bug reports and missing-game requests submitted by the desktop app."],
  moderation: ["Anti-Cheat & Integrity", "Moderation Ledger", "Review anomalous quest totals, ban public standings, reset records, or erase profiles."],
  risk: ["Anti-Bot Fortress", "Risk Queue", "High-risk devices, shadow quarantines, and salted subnet clusters. Every enforcement action is audited."],
  catalog: ["Detectable Catalog", "Edge Mirror Verification", "Verify the public campaign catalog mirror against local desktop library schemas."],
  release: ["Release Engineering", "Version Surfaces", "Update operational version metadata stored in D1 for desktop clients and installers."],
};

function csrfToken() {
  const match = document.cookie.match(/(?:^|;\s*)__Host-lq_admin_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}

async function api(path, options = {}) {
  try {
    const method = options.method || "GET";
    const response = await fetch(path, {
      credentials: "same-origin",
      cache: "no-store",
      ...options,
      headers: {
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(method !== "GET" && method !== "HEAD" ? { "X-Admin-CSRF": csrfToken(), "X-CSRF-Token": csrfToken() } : {}),
        ...(options.headers || {}),
      },
    });
    const payload = await response.json().catch(() => ({}));
    return { response, payload };
  } catch (error) {
    return {
      response: { ok: false, status: 0, statusText: error?.message || "Network Error" },
      payload: { success: false, error: error?.message || "Network request failed" },
    };
  }
}

function setHeaderState(label, authenticated = false) {
  if (!elements.headerState) return;
  elements.headerState.dataset.state = authenticated ? "authenticated" : "restricted";
  const text = elements.headerState.querySelector("span:last-child");
  if (text) text.textContent = label;
}

function toast(message) {
  document.querySelector(".ops-toast")?.remove();
  const node = document.createElement("div");
  node.className = "ops-toast";
  node.setAttribute("role", "status");
  node.textContent = message;
  document.body.append(node);
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => node.remove(), 3200);
}

function showLogin(message = "") {
  window.scrollTo(0, 0);
  if (elements.dashboard) elements.dashboard.hidden = true;
  if (elements.loginView) elements.loginView.hidden = false;
  if (elements.password) elements.password.value = "";
  if (elements.loginStatus) elements.loginStatus.textContent = message;
  setHeaderState("RESTRICTED", false);
  if (elements.paletteOpen) elements.paletteOpen.hidden = true;
  if (elements.logout) elements.logout.hidden = true;
  if (elements.footerState) elements.footerState.textContent = "Restricted / no data loaded";
  if (elements.footerSync) elements.footerSync.textContent = "Awaiting authentication";
  try {
    elements.password?.focus();
  } catch {}
}

function showDashboard() {
  window.scrollTo(0, 0);
  if (elements.loginView) elements.loginView.hidden = true;
  if (elements.dashboard) elements.dashboard.hidden = false;
  if (elements.paletteOpen) elements.paletteOpen.hidden = false;
  if (elements.logout) elements.logout.hidden = false;
  setHeaderState("AUTHENTICATED", true);
}

function setSection(section) {
  if (!sectionCopy[section]) return;
  state.section = section;
  elements.navItems.forEach((item) => {
    const active = item.dataset.section === section;
    item.toggleAttribute("aria-current", active);
    if (active) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  });
  elements.panels.forEach((panel) => {
    panel.hidden = panel.dataset.panel !== section;
  });
  if (elements.sectionKicker) elements.sectionKicker.textContent = sectionCopy[section][0];
  if (elements.sectionTitle) elements.sectionTitle.textContent = sectionCopy[section][1];
  if (elements.sectionDesc) elements.sectionDesc.textContent = sectionCopy[section][2] || "";
  if (section === "overview") renderOverview();
  if (section === "members") renderMembers();
  if (section === "abuse") renderAbuse();
  if (section === "audit") renderAudit();
  if (section === "support") renderSupport();
  if (section === "moderation") renderModeration();
  if (section === "risk") renderRisk();
  if (section === "catalog") renderCatalog();
  if (section === "release") renderRelease();
}

function number(value) {
  return formatNumber.format(Number(value) || 0);
}

function shortDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString([], { month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function shortVersion(value) {
  return value ? `v${value}` : "—";
}

function el(tag, className = "", text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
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

function renderOverview() {
  const data = state.data;
  const stats = data?.stats || {};
  elements.statUsers.textContent = number(stats.totalUsers);
  elements.statQuests.textContent = number(stats.totalQuests);
  elements.statOrbs.textContent = number(stats.totalOrbs);
  elements.statHours.textContent = number(stats.totalHours);

  const health = state.health;
  const counts = health?.counts || {};
  elements.healthStatus.textContent = health ? "Operational" : "Connecting";
  elements.healthStatus.className = health ? "ops-status-pill ops-status-pill--ok" : "ops-status-pill";
  elements.healthLatency.textContent = health ? `${health.latencyMs} ms` : "—";
  elements.healthRows.textContent = `${number(counts.users)} users / ${number(counts.events)} events`;
  elements.healthSupport.textContent = number(counts.openSupport);
  elements.healthBanned.textContent = number(counts.banned);
  elements.healthSync.textContent = health ? `D1 response synced (${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })})` : "Awaiting edge response";
  elements.railStatus.textContent = health ? "D1 connected" : "Connecting to D1";
  elements.railLatency.textContent = health ? `${health.latencyMs} ms` : "— ms";

  const release = state.release;
  elements.releaseAppSummary.textContent = shortVersion(release?.appVersion);
  elements.releaseInstallerSummary.textContent = shortVersion(release?.installerVersion);
  elements.releaseLedgerSummary.textContent = data?.leaderboardStatus === "live" ? "Live" : "In build";
  elements.releaseCatalogSummary.textContent = state.catalog?.activeQuests ? `${number(state.catalog.activeQuests)} campaigns` : "—";
  elements.releaseChannelPill.textContent = release?.channel || "stable";

  elements.ledgerControlState.textContent = data?.leaderboardStatus === "live" ? "Live" : "In build";
  elements.ledgerControlState.className = data?.leaderboardStatus === "live" ? "ops-status-pill ops-status-pill--ok" : "ops-status-pill ops-status-pill--warn";
  elements.stateButtons.forEach((btn) => {
    btn.dataset.active = String(btn.dataset.state === (data?.leaderboardStatus || "in_build"));
  });

  renderPreviews();
}

function renderPreviews() {
  elements.supportPreview.replaceChildren();
  const openSupport = state.support.filter((item) => item.status === "open").slice(0, 4);
  if (!openSupport.length) {
    elements.supportPreview.append(el("div", "ops-empty", "No support requests pending triage."));
  } else {
    openSupport.forEach((item) => {
      const row = el("div", "ops-mini-row");
      row.append(el("strong", "", item.title || item.ticket_id), el("span", "ops-badge-tag", item.platform || "App"), el("span", "ops-status-pill ops-status-pill--warn", item.status));
      row.addEventListener("click", () => {
        setSection("support");
        openSupport(item.id);
      });
      elements.supportPreview.append(row);
    });
  }

  elements.moderationPreview.replaceChildren();
  const flagged = (state.data?.users || []).filter((user) => Number(user.flagged) === 1 || user.moderation_status === "banned").slice(0, 4);
  if (!flagged.length) {
    elements.moderationPreview.append(el("div", "ops-empty", "No anomalous records currently flagged."));
  } else {
    flagged.forEach((user) => {
      const row = el("div", "ops-mini-row");
      row.append(el("strong", "", user.display_name), el("span", "ops-mono", `${number(user.total_quests)} quests`), el("span", `ops-status-pill ops-status-pill--${user.moderation_status === "banned" ? "danger" : "warn"}`, user.moderation_status === "banned" ? "banned" : "flagged"));
      row.addEventListener("click", () => setSection("moderation"));
      elements.moderationPreview.append(row);
    });
  }
}

async function loadOverview() {
  const [dash, health] = await Promise.all([api("/api/admin/data"), api("/api/admin/health")]);
  if (dash.response.status === 401 || health.response.status === 401) {
    showLogin("Session expired. Authenticate again.");
    return;
  }
  if (dash.response.ok && dash.payload.success) state.data = dash.payload;
  if (health.response.ok && health.payload.success) state.health = health.payload;
  renderOverview();
}

async function loadSupport() {
  const { response, payload } = await api("/api/admin/support");
  if (response.status === 401) {
    showLogin("Session expired. Authenticate again.");
    return;
  }
  if (!response.ok || !payload.success) {
    toast(payload.error || "Unable to load support queue.");
    return;
  }
  state.support = payload.requests || [];
  state.supportCounts = payload.counts || {};
  renderSupport();
}

function renderSupport() {
  const query = state.supportQuery.toLowerCase();
  const filtered = state.support.filter((request) => {
    if (state.supportFilter !== "all" && request.status !== state.supportFilter) return false;
    if (!query) return true;
    return [request.ticket_id, request.title, request.description, request.application_id, request.executable_name, request.contact]
      .some((value) => String(value || "").toLowerCase().includes(query));
  });
  elements.supportBody.replaceChildren();
  elements.supportCount.textContent = `${filtered.length} of ${state.support.length} requests`;
  elements.supportSync.textContent = `Counts · open ${state.supportCounts.open || 0} · triaged ${state.supportCounts.triaged || 0} · resolved ${state.supportCounts.resolved || 0} · spam ${state.supportCounts.spam || 0}`;

  if (filtered.length === 0) {
    const row = el("tr");
    const cell = el("td");
    cell.colSpan = 7;
    const emptyBox = el("div", "ops-empty-state");
    const iconWrap = el("div", "ops-empty-icon");
    iconWrap.append(icon("#i-inbox"));
    emptyBox.append(iconWrap, el("h4", "ops-empty-title", state.supportFilter === "open" ? "The open queue is clear" : "No matching requests"), el("p", "ops-empty-text", "No support requests or game missing reports require triage."));
    cell.append(emptyBox);
    row.append(cell);
    elements.supportBody.append(row);
  } else {
    filtered.forEach((request) => {
      const row = el("tr");
      row.dataset.status = request.status;
      const checkCell = el("td", "check");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.className = "ops-check";
      checkbox.checked = state.selectedSupport.has(request.id);
      checkbox.setAttribute("aria-label", `Select ${request.ticket_id}`);
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) state.selectedSupport.add(request.id);
        else state.selectedSupport.delete(request.id);
        updateBulkState();
      });
      checkCell.append(checkbox);
      row.append(checkCell);

      const ticketCell = el("td");
      ticketCell.append(el("span", "ops-ticket-chip", request.ticket_id));
      row.append(ticketCell);

      const typeCell = el("td");
      typeCell.append(el("span", `ops-type-tag ops-type-tag--${request.type === "game_request" ? "game" : "bug"}`, request.type === "game_request" ? "Game request" : "Bug report"));
      row.append(typeCell);

      const titleCell = el("td");
      const titleWrap = el("div", "ops-table-title");
      titleWrap.append(el("strong", "", request.title || "Untitled report"), el("span", "ops-mono ops-subtle", `${request.platform || "unknown"} · ${shortDate(request.created_at)}`));
      titleCell.append(titleWrap);
      row.append(titleCell);

      const platCell = el("td");
      platCell.append(el("span", "ops-platform-tag", request.platform || "desktop"));
      row.append(platCell);

      const statusCell = el("td");
      const statusPill = el("span", `ops-status-pill ops-status-pill--${request.status === "open" ? "warn" : request.status === "resolved" ? "ok" : "muted"}`, request.status);
      statusCell.append(statusPill);
      row.append(statusCell);

      const actionCell = el("td");
      const openBtn = el("button", "ops-micro-btn ops-micro-btn--primary", "Open");
      openBtn.type = "button";
      openBtn.addEventListener("click", () => openSupport(request.id));
      actionCell.append(openBtn);
      row.append(actionCell);

      elements.supportBody.append(row);
    });
  }

  elements.supportSelectAll.checked = filtered.length > 0 && filtered.every((request) => state.selectedSupport.has(request.id));
  elements.supportSelectAll.indeterminate = filtered.some((request) => state.selectedSupport.has(request.id)) && !elements.supportSelectAll.checked;
  updateBulkState();
}

function updateBulkState() {
  elements.supportResolveSelected.disabled = state.selectedSupport.size === 0;
  elements.supportDeleteSelected.disabled = state.selectedSupport.size === 0;
}

function renderModeration() {
  const users = state.data?.users || [];
  elements.moderationBody.replaceChildren();
  elements.moderationCount.textContent = `${users.length} record${users.length === 1 ? "" : "s"} · ${users.filter((user) => Number(user.flagged) === 1).length} flagged`;
  if (users.length === 0) {
    const row = el("tr");
    const cell = el("td");
    cell.colSpan = 8;
    cell.append(el("div", "ops-empty", "No community records have been created yet."));
    row.append(cell);
    elements.moderationBody.append(row);
    return;
  }
  users.forEach((user) => {
    const row = el("tr");
    row.dataset.flagged = String(Number(user.flagged) === 1);
    row.dataset.banned = String(user.moderation_status === "banned");

    const runner = el("td");
    const title = el("div", "ops-table-title");
    title.append(el("strong", "", user.display_name), el("span", "ops-mono ops-subtle", `usr_${String(user.id).slice(4, 12)}`));
    runner.append(title);

    const platCell = el("td");
    platCell.append(el("span", "ops-platform-tag", user.platform || "Desktop"));

    row.append(runner, platCell, el("td", "num", number(user.total_quests)), el("td", "num", number(user.total_orbs)), el("td", "num", number(user.active_days)));

    const integrityCell = el("td");
    const isFlagged = Number(user.flagged) === 1;
    integrityCell.append(el("span", `ops-status-pill ops-status-pill--${isFlagged ? "warn" : "ok"}`, isFlagged ? "Review" : "Within bounds"));
    row.append(integrityCell);

    const statusCell = el("td");
    const isBanned = user.moderation_status === "banned";
    statusCell.append(el("span", `ops-status-pill ops-status-pill--${isBanned ? "danger" : "ok"}`, isBanned ? "Banned" : "Active"));
    row.append(statusCell);

    const actions = el("td");
    const buttons = el("div", "ops-actions");
    const ban = el("button", `ops-micro-btn ops-micro-btn--${isBanned ? "secondary" : "danger"}`, isBanned ? "Restore" : "Ban");
    ban.type = "button";
    ban.addEventListener("click", () => {
      const action = user.moderation_status === "banned" ? "clear" : "ban";
      confirmAction(
        action === "ban" ? "Ban public visibility" : "Restore public visibility",
        action === "ban"
          ? `Ban ${user.display_name} from the public leaderboard? The record stays in D1 but is excluded from standings.`
          : `Restore ${user.display_name} to public standings?`,
        action === "ban" ? "Ban record" : "Restore record",
        () => moderate(user.id, action)
      );
    });
    const reset = el("button", "ops-micro-btn", "Reset");
    reset.type = "button";
    reset.addEventListener("click", () => {
      confirmAction(
        "Reset record totals",
        `Reset ${user.display_name}'s public totals and delete every associated quest event? The profile stays in D1.`,
        "Reset record",
        () => moderate(user.id, "reset")
      );
    });
    const erase = el("button", "ops-micro-btn ops-micro-btn--danger-ghost", "Erase");
    erase.type = "button";
    erase.addEventListener("click", () => {
      confirmAction(
        "Erase community record",
        `Permanently delete ${user.display_name} and every associated quest event? This cannot be undone.`,
        "Erase record",
        () => moderate(user.id, "erase")
      );
    });
    buttons.append(ban, reset, erase);
    actions.append(buttons);
    row.append(actions);
    elements.moderationBody.append(row);
  });
}

function renderCatalog() {
  const catalog = state.catalog;
  elements.catalogCount.textContent = catalog ? number(catalog.activeQuests) : "—";
  elements.catalogVerified.textContent = catalog?.verifiedAt ? `Verified ${shortDate(catalog.verifiedAt)}` : "Not verified this session";
  elements.catalogList.replaceChildren();
  for (const game of catalog?.games || []) {
    const row = el("div", "ops-catalog-card");
    const head = el("div", "ops-catalog-card-head");
    head.append(el("strong", "ops-catalog-title", game.name), el("span", "ops-platform-tag", game.category || "Uncategorized"));
    const foot = el("div", "ops-catalog-card-foot");
    foot.append(el("code", "ops-code-chip", game.id), el("span", "ops-reward-pill", game.reward || "700 Orbs"));
    row.append(head, foot);
    elements.catalogList.append(row);
  }
}

function renderRelease() {
  const release = state.release;
  if (!release) return;
  elements.releaseApp.value = release.appVersion || "";
  elements.releaseInstaller.value = release.installerVersion || "";
  elements.releaseChannel.value = release.channel || "stable";
  elements.releaseChannelPill.textContent = release.channel || "stable";
  elements.releaseAppSummary.textContent = shortVersion(release.appVersion);
  elements.releaseInstallerSummary.textContent = shortVersion(release.installerVersion);
}

function renderAll() {
  renderOverview();
  renderSupport();
  renderModeration();
  renderCatalog();
  renderRelease();
}

async function loadCatalog() {
  const { response, payload } = await api("/api/admin/catalog");
  if (response.ok && payload.success) state.catalog = payload;
  renderCatalog();
}

async function loadRelease() {
  const { response, payload } = await api("/api/admin/release");
  if (response.ok && payload.success) state.release = payload;
  renderRelease();
}

async function loadAll() {
  if (state.loading) return;
  state.loading = true;
  elements.refresh.classList.add("ops-spin");
  try {
    await Promise.all([loadOverview(), loadSupport(), loadCatalog(), loadRelease(), loadSuite()]);
    elements.footerState.textContent = "Authenticated / Edge Control";
    elements.footerSync.textContent = `Synced ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  } finally {
    state.loading = false;
    elements.refresh.classList.remove("ops-spin");
  }
}

async function openSupport(id) {
  const request = state.support.find((item) => item.id === id);
  if (!request) return;
  state.supportDetail = request;
  elements.supportDialogTitle.textContent = `${request.ticket_id} · ${request.title || "Request"}`;
  elements.supportDetail.replaceChildren();

  const add = (label, value) => {
    const section = el("div", "ops-detail-section");
    section.append(el("div", "ops-detail-label", label), el("div", "ops-detail-value", value || "—"));
    elements.supportDetail.append(section);
  };

  add("Ticket ID", request.ticket_id);
  add("Type", request.type === "game_request" ? "Missing Game Request" : "Bug Report");
  add("Title", request.title);
  add("Description", request.description);
  add("Platform", request.platform);
  add("Application ID", request.application_id);
  add("Executable Name", request.executable_name);
  add("Contact", request.contact);
  add("Submitted", shortDate(request.created_at));
  add("Status", request.status);

  showModal(elements.supportDialog);
}

async function updateSupport(ids, status) {
  if (!ids.length) return;
  const { response, payload } = await api("/api/admin/support/status", {
    method: "POST",
    body: JSON.stringify({ ids, status }),
  });
  if (!response.ok || !payload.success) {
    toast(payload.error || "Support update failed.");
    return;
  }
  toast(`Updated ${ids.length} request${ids.length === 1 ? "" : "s"} to ${status}.`);
  state.selectedSupport.clear();
  await loadSupport();
}

async function deleteSupport(ids) {
  if (!ids.length) return;
  const { response, payload } = await api("/api/admin/support/delete", {
    method: "POST",
    body: JSON.stringify({ ids }),
  });
  if (!response.ok || !payload.success) {
    toast(payload.error || "Support deletion failed.");
    return;
  }
  toast(`${ids.length} request${ids.length === 1 ? "" : "s"} deleted.`);
  state.selectedSupport.clear();
  await loadAll();
}

function showModal(dialog) {
  if (!dialog) return;
  dialog._returnFocus = document.activeElement;
  if (!dialog.open) dialog.showModal();
}

function openConfirm(title, copy, label, onConfirm, warning = "") {
  elements.confirmTitle.textContent = title;
  elements.confirmCopy.textContent = copy;
  elements.confirmAction.textContent = label;
  elements.confirmWarning.textContent = warning || "This action is logged to the production D1 immutable ledger.";
  state.confirmAction = onConfirm;
  showModal(elements.confirmDialog);
}

function confirmAction(title, copy, label, onConfirm, warning = "") {
  openConfirm(title, copy, label, onConfirm, warning);
}

async function moderate(userId, action) {
  const { response, payload } = await api("/api/admin/moderation", {
    method: "POST",
    body: JSON.stringify({ userId, action }),
  });
  if (!response.ok || !payload.success) {
    toast(payload.error || "Moderation action failed.");
    return;
  }
  toast("Leaderboard record updated.");
  await loadAll();
}

function openPalette() {
  elements.paletteInput.value = "";
  buildPalette("");
  showModal(elements.paletteDialog);
  elements.paletteInput.focus();
}

function paletteActions() {
  return [
    { label: "Overview", detail: "Mission overview & telemetry", icon: "#i-overview", run: () => setSection("overview"), key: "⌘1" },
    { label: "Members & Telemetry", detail: "Searchable member ledger", icon: "#i-users", run: () => setSection("members"), key: "⌘2" },
    { label: "Abuse & Bans", detail: "Bans, timeouts & protection", icon: "#i-ban", run: () => setSection("abuse"), key: "⌘3" },
    { label: "Audit Log", detail: "Immutable trail of admin actions", icon: "#i-audit", run: () => setSection("audit"), key: "⌘4" },
    { label: "Support & Requests", detail: "Triage queue & bug reports", icon: "#i-support", run: () => setSection("support"), key: "⌘5" },
    { label: "Leaderboard Moderation", detail: "Anti-cheat integrity ledger", icon: "#i-shield", run: () => setSection("moderation"), key: "⌘6" },
    { label: "Detectable Catalog", detail: "Verify public edge mirror", icon: "#i-catalog", run: () => setSection("catalog"), key: "⌘7" },
    { label: "Release Config", detail: "Desktop & installer versions", icon: "#i-release", run: () => setSection("release"), key: "⌘8" },
    { label: "Refresh All Data", detail: "Query D1 and edge endpoints", icon: "#i-refresh", run: () => void loadAll(), key: "" },
    { label: "Export D1 Snapshot", detail: "Full JSON backup of operational state", icon: "#i-download", run: () => void exportSnapshot(), key: "" },
    { label: "Export Members CSV", detail: "Download community rows as CSV", icon: "#i-download", run: exportCsv, key: "" },
    { label: "Lock Session", detail: "Sign out and clear session state", icon: "#i-lock", run: () => void logout(), key: "" },
  ];
}

function buildPalette(query) {
  const normalized = query.toLowerCase();
  state.paletteActions = paletteActions().filter((action) => `${action.label} ${action.detail}`.toLowerCase().includes(normalized));
  state.paletteIndex = 0;
  elements.paletteList.replaceChildren();
  if (!state.paletteActions.length) {
    elements.paletteList.append(el("div", "ops-empty", "No matching actions found."));
    return;
  }
  state.paletteActions.forEach((action, index) => {
    const option = el("button", "ops-palette-option");
    option.type = "button";
    option.setAttribute("role", "option");
    option.dataset.active = String(index === state.paletteIndex);
    option.setAttribute("aria-selected", String(index === state.paletteIndex));
    option.append(icon(action.icon), el("span", "", action.label));
    if (action.key) option.append(el("kbd", "", action.key));
    option.addEventListener("click", () => runPaletteAction(action));
    elements.paletteList.append(option);
  });
}

function selectPalette(index) {
  const options = [...elements.paletteList.querySelectorAll(".ops-palette-option")];
  if (!options.length) return;
  state.paletteIndex = (index + options.length) % options.length;
  options.forEach((option, optionIndex) => {
    option.dataset.active = String(optionIndex === state.paletteIndex);
    option.setAttribute("aria-selected", String(optionIndex === state.paletteIndex));
  });
}

function runPaletteAction(action) {
  elements.paletteDialog.close();
  action.run();
}

function closeDialog(id) {
  const dialog = document.getElementById(id);
  if (dialog?.open) dialog.close();
}

[elements.paletteDialog, elements.supportDialog, elements.confirmDialog].forEach((dialog) => {
  if (!dialog) return;
  dialog.addEventListener("close", () => {
    const target = dialog._returnFocus;
    dialog._returnFocus = null;
    if (target && target.isConnected) target.focus();
  });
});

async function logout() {
  const { response } = await api("/api/admin/logout", { method: "POST" });
  if (!response.ok) toast("Session lock request failed.");
  state.data = null;
  state.support = [];
  state.health = null;
  state.catalog = null;
  state.release = null;
  showLogin();
}

function csvEscape(value) {
  const text = String(value ?? "").replace(/"/g, '""');
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe}"`;
}

function downloadFile(name, type, content) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function exportJson() {
  downloadFile(
    `lunarquest-admin-${new Date().toISOString().slice(0, 10)}.json`,
    "application/json",
    JSON.stringify({ exportedAt: new Date().toISOString(), data: state.data, support: state.support, health: state.health, catalog: state.catalog, release: state.release }, null, 2)
  );
  toast("JSON export created.");
}

function exportCsv() {
  const users = state.data?.users || [];
  const header = ["id", "display_name", "platform", "total_quests", "total_minutes", "total_orbs", "active_days", "flagged", "moderation_status", "last_active_at"];
  const rows = users.map((user) => header.map((key) => csvEscape(user[key])).join(","));
  downloadFile(
    `lunarquest-community-${new Date().toISOString().slice(0, 10)}.csv`,
    "text/csv;charset=utf-8",
    [header.map(csvEscape).join(","), ...rows].join("\n")
  );
  toast("CSV export created.");
}

elements.loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const password = elements.password.value;
  if (!password) {
    elements.loginStatus.textContent = "Enter the administrator key.";
    return;
  }
  elements.loginBtn.disabled = true;
  elements.loginBtn.textContent = "Verifying...";
  elements.loginStatus.textContent = "Verifying edge session...";
  try {
    const { response, payload } = await api("/api/admin/login", {
      method: "POST",
      body: JSON.stringify({ password }),
    });
    if (!response.ok || !payload.success) {
      throw new Error(response.status === 429 ? "Too many attempts. Try again later." : "Invalid administrator key.");
    }
    elements.password.value = "";
    showDashboard();
    await loadAll();
    await loadSuite();
  } catch (error) {
    elements.loginStatus.textContent = error.message;
    elements.password.value = "";
    elements.password.focus();
  } finally {
    elements.loginBtn.disabled = false;
    elements.loginBtn.textContent = "Authenticate";
  }
});

elements.logout.addEventListener("click", () => {
  confirmAction("Lock mission control", "End this browser session? The next request will require the administrator key again.", "Lock session", () => void logout(), "This clears the HttpOnly session and CSRF cookies.");
});

elements.refresh.addEventListener("click", () => void loadAll());
elements.navItems.forEach((item) => item.addEventListener("click", () => setSection(item.dataset.section)));
elements.riskRefresh?.addEventListener("click", () => void loadSuite());
document.querySelectorAll("[data-go-section]").forEach((button) => {
  button.addEventListener("click", () => setSection(button.dataset.goSection));
});

elements.stateButtons.forEach((button) => {
  button.addEventListener("click", async () => {
    if (button.dataset.state === state.data?.leaderboardStatus) return;
    const { response, payload } = await api("/api/admin/status", {
      method: "POST",
      body: JSON.stringify({ status: button.dataset.state }),
    });
    if (!response.ok || !payload.success) {
      toast(payload.error || "State update failed.");
      return;
    }
    state.data.leaderboardStatus = payload.leaderboardStatus;
    renderOverview();
    toast(payload.leaderboardStatus === "live" ? "Public standings set to live." : "Public standings set to in build.");
  });
});

document.querySelectorAll("[data-support-filter]").forEach((button) => {
  button.addEventListener("click", () => {
    state.supportFilter = button.dataset.supportFilter;
    document.querySelectorAll("[data-support-filter]").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
    state.selectedSupport.clear();
    renderSupport();
  });
});
elements.supportSearch.addEventListener("input", (event) => {
  state.supportQuery = event.target.value.trim();
  renderSupport();
});
elements.supportSelectAll.addEventListener("change", () => {
  const query = state.supportQuery.toLowerCase();
  state.support.filter((request) => {
    if (state.supportFilter !== "all" && request.status !== state.supportFilter) return false;
    if (!query) return true;
    return [request.ticket_id, request.title, request.description, request.application_id, request.executable_name, request.contact]
      .some((value) => String(value || "").toLowerCase().includes(query));
  }).forEach((request) => {
    if (elements.supportSelectAll.checked) state.selectedSupport.add(request.id);
    else state.selectedSupport.delete(request.id);
  });
  renderSupport();
});
elements.supportResolveSelected.addEventListener("click", () => void updateSupport([...state.selectedSupport], "resolved"));
elements.supportDeleteSelected.addEventListener("click", () => {
  confirmAction("Delete support requests", "Permanently delete the selected support requests?", "Delete requests", () => void deleteSupport([...state.selectedSupport]));
});
elements.moderationRefresh.addEventListener("click", () => void loadAll());
elements.catalogVerify.addEventListener("click", async () => {
  const { response, payload } = await api("/api/admin/catalog/sync", { method: "POST" });
  if (!response.ok || !payload.success) {
    toast(payload.error || "Catalog verification failed.");
    return;
  }
  state.catalog = { ...(state.catalog || {}), activeQuests: payload.activeQuests, verifiedAt: payload.verifiedAt };
  renderCatalog();
  renderOverview();
  toast("Edge catalog mirror verified.");
});
byId("compliance-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = byId("compliance-status");
  const blockedAppIds = String(byId("compliance-blocked")?.value || "")
    .split(/[,\s]+/)
    .map((value) => value.trim())
    .filter(Boolean);
  const disabledFeatures = String(byId("compliance-features")?.value || "")
    .split(/[,\s]+/)
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  const complianceNotice = String(byId("compliance-notice")?.value || "").trim();
  if (status) status.textContent = "Publishing signed compliance manifest...";
  const { response, payload } = await api("/api/admin/config", {
    method: "POST",
    body: JSON.stringify({ blockedAppIds, disabledFeatures, complianceNotice }),
  });
  if (!response.ok || !payload.success) {
    if (status) status.textContent = payload.error || "Compliance manifest update failed.";
    return;
  }
  suiteState.config = payload.config;
  updateKillSwitches();
  if (status) status.textContent = "Compliance manifest published. Clients will apply it within five minutes.";
  toast("Compliance manifest published.");
});

elements.releaseForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  elements.releaseSave.disabled = true;
  elements.releaseStatus.textContent = "Saving version config...";
  const { response, payload } = await api("/api/admin/release", {
    method: "POST",
    body: JSON.stringify({ appVersion: elements.releaseApp.value, installerVersion: elements.releaseInstaller.value, channel: elements.releaseChannel.value }),
  });
  elements.releaseSave.disabled = false;
  if (!response.ok || !payload.success) {
    elements.releaseStatus.textContent = payload.error || "Release config update failed.";
    return;
  }
  state.release = payload;
  elements.releaseStatus.textContent = "Version config saved to D1.";
  renderRelease();
  renderOverview();
  toast("Release config saved.");
});
elements.exportJson.addEventListener("click", exportJson);
elements.exportCsv.addEventListener("click", exportCsv);

elements.supportDetailTriaged.addEventListener("click", () => {
  if (state.supportDetail) void updateSupport([state.supportDetail.id], "triaged").then(() => closeDialog("support-dialog"));
});
elements.supportDetailResolved.addEventListener("click", () => {
  if (state.supportDetail) void updateSupport([state.supportDetail.id], "resolved").then(() => closeDialog("support-dialog"));
});
document.querySelectorAll("[data-close]").forEach((button) => button.addEventListener("click", () => closeDialog(button.dataset.close)));
[elements.paletteDialog, elements.supportDialog, elements.confirmDialog].forEach((dialog) => {
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
});
[elements.paletteOpen, elements.paletteTrigger].forEach((button) => button.addEventListener("click", openPalette));
elements.paletteInput.addEventListener("input", (event) => buildPalette(event.target.value));
elements.paletteInput.addEventListener("keydown", (event) => {
  if (event.key === "ArrowDown") {
    event.preventDefault();
    selectPalette(state.paletteIndex + 1);
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    selectPalette(state.paletteIndex - 1);
  } else if (event.key === "Enter") {
    event.preventDefault();
    const action = state.paletteActions[state.paletteIndex];
    if (action) runPaletteAction(action);
  }
});
document.addEventListener("keydown", (event) => {
  const modifier = event.metaKey || event.ctrlKey;
  if (modifier && event.key.toLowerCase() === "k") {
    event.preventDefault();
    if (!elements.paletteDialog.open) openPalette();
  }
  if (modifier && /^[1-8]$/.test(event.key) && !elements.dashboard.hidden) {
    event.preventDefault();
    setSection(["overview", "members", "abuse", "audit", "support", "moderation", "catalog", "release"][Number(event.key) - 1]);
  }
});
elements.confirmAction.addEventListener("click", async () => {
  const action = state.confirmAction;
  state.confirmAction = null;
  elements.confirmDialog.close();
  if (typeof action === "function") await action();
});

document.querySelectorAll("[data-spotlight]").forEach((surface) => {
  surface.addEventListener("pointermove", (event) => {
    const rect = surface.getBoundingClientRect();
    surface.style.setProperty("--mx", `${event.clientX - rect.left}px`);
    surface.style.setProperty("--my", `${event.clientY - rect.top}px`);
  });
});

/* ================= Mission Control Suite: Members, Bans, Audit ================= */
const suiteState = {
  config: null,
  members: [],
  bans: [],
  flags: [],
  audit: [],
  risk: [],
  member: null,
  events: [],
  selected: new Set(),
  status: "all",
  os: "all",
  sort: "quests",
  query: "",
  timer: null,
};

const byId = (id) => document.getElementById(id);

function memberStatus(member) {
  if (member.banMode) {
    return { label: `${member.banMode.toLowerCase()}-banned`, tone: member.banMode === "SHADOW" ? "muted" : "danger" };
  }
  if (member.flagged || Number(member.riskScore) >= 70) return { label: "flagged", tone: "warn" };
  return { label: "active", tone: "ok" };
}

function microButton(label, tone = "default", onClick) {
  let cls = "ops-micro-btn";
  if (tone === "primary") cls += " ops-micro-btn--primary";
  else if (tone === "danger") cls += " ops-micro-btn--danger";
  else if (tone === "danger-ghost") cls += " ops-micro-btn--danger-ghost";
  else if (tone === "secondary") cls += " ops-micro-btn--secondary";
  const button = el("button", cls, label);
  button.type = "button";
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    onClick();
  });
  return button;
}

function selectCell(parent, id, checked, label) {
  const td = el("td", "check");
  const input = document.createElement("input");
  input.type = "checkbox";
  input.className = "ops-check";
  input.checked = checked;
  input.setAttribute("aria-label", label);
  input.addEventListener("change", () => {
    if (input.checked) suiteState.selected.add(id);
    else suiteState.selected.delete(id);
    updateBulkBan();
  });
  td.append(input);
  parent.append(td);
}

function tableCell(parent, text, className = "") {
  parent.append(el("td", className, text));
}

function renderMembers() {
  const body = byId("members-body");
  if (!body) return;
  body.replaceChildren();
  const members = suiteState.members;
  if (members.length === 0) {
    const tr = el("tr");
    const td = el("td");
    td.colSpan = 10;
    const emptyBox = el("div", "ops-empty-state");
    const iconWrap = el("div", "ops-empty-icon");
    iconWrap.append(icon("#i-users"));
    emptyBox.append(iconWrap, el("h4", "ops-empty-title", "No members found"), el("p", "ops-empty-text", "No runners match the selected filter criteria or search query."));
    td.append(emptyBox);
    tr.append(td);
    body.append(tr);
  } else {
    members.forEach((member) => {
      const tr = el("tr");
      selectCell(tr, member.id, suiteState.selected.has(member.id), `Select ${member.displayName}`);

      const status = memberStatus(member);
      const statusTd = el("td");
      statusTd.append(el("span", `ops-status-pill ops-status-pill--${status.tone}`, status.label));
      tr.append(statusTd);

      const handleTd = el("td");
      const titleWrap = el("div", "ops-table-title");
      titleWrap.append(el("strong", "", member.displayName || "Runner"), el("span", "ops-mono ops-subtle", member.deviceHash ? `${member.deviceHash.slice(0, 14)}…` : "no hash"));
      handleTd.append(titleWrap);
      tr.append(handleTd);

      const osTd = el("td");
      const osWrap = el("div", "ops-os-wrap");
      osWrap.append(el("span", "ops-platform-tag", member.platform || "Desktop"), el("span", "ops-mono ops-subtle", member.clientVersion ? `v${member.clientVersion}` : "—"));
      osTd.append(osWrap);
      tr.append(osTd);

      tableCell(tr, number(member.totalOrbs), "num ops-mono");
      const minutes = Number(member.totalMinutes) || 0;
      tableCell(tr, `${Math.floor(minutes / 60)}h ${minutes % 60}m`, "num ops-mono");
      tableCell(tr, number(member.totalQuests), "num ops-mono");

      const riskTd = el("td", "num");
      const risk = Number(member.riskScore) || 0;
      riskTd.append(el("span", `ops-risk-badge ops-risk-badge--${risk >= 70 ? "danger" : risk >= 40 ? "warn" : "ok"}`, String(risk)));
      tr.append(riskTd);

      tableCell(tr, shortDate(member.lastActiveAt || member.lastEventAt), "ops-mono");

      const actions = el("td", "ops-actions-cell");
      actions.append(microButton("Inspect", "primary", () => void openMember(member.id)));
      actions.append(microButton("Flag", "default", () => confirmMemberAction(member.id, "flag", "Flag member", "Mark this member as flagged for manual security review.", "Flag")));
      actions.append(microButton("Ban", "danger", () => quickBan(member.id)));
      actions.append(microButton("Reset", "default", () => confirmMemberAction(member.id, "reset", "Reset stats", "Delete this member's quest events and zero all totals.", "Reset")));
      actions.append(microButton("Purge", "danger-ghost", () => confirmMemberAction(member.id, "purge", "Permanent GDPR purge", "Delete public profile, quest history, telemetry, and moderation rows.", "Purge")));
      tr.append(actions);

      tr.addEventListener("click", (event) => {
        if (event.target.closest("button, input")) return;
        void openMember(member.id);
      });
      body.append(tr);
    });
  }
  byId("members-count").textContent = `${members.length} member${members.length === 1 ? "" : "s"}`;
  byId("members-sync").textContent = `Synced ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} / D1`;
  updateBulkBan();
}

function updateBulkBan() {
  const button = byId("members-bulk-ban");
  if (!button) return;
  button.disabled = suiteState.selected.size === 0;
  button.textContent = suiteState.selected.size > 0 ? `Bulk Ban & Wipe Scores (${suiteState.selected.size})` : "Bulk Ban & Wipe Scores";
}

function memberQueryString() {
  const params = new URLSearchParams({
    status: suiteState.status,
    os: suiteState.os,
    sort: suiteState.sort,
    limit: "200",
  });
  if (suiteState.query) params.set("q", suiteState.query);
  return params.toString();
}

async function loadMembers() {
  const { response, payload } = await api(`/api/admin/members?${memberQueryString()}`);
  if (response.status === 401) {
    showLogin("Session expired. Authenticate again.");
    return;
  }
  if (!response.ok || !payload.success) {
    toast(payload.error || "Unable to load members.");
    return;
  }
  suiteState.members = payload.members || [];
  renderMembers();
}

function confirmMemberAction(id, action, title, copy, label) {
  openConfirm(title, copy, label, async () => {
    const { response, payload } = await api("/api/admin/members/action", {
      method: "POST",
      body: JSON.stringify({
        userId: id,
        action,
        reason: action === "flag" ? "manual flag from member directory" : "admin action",
      }),
    });
    if (!response.ok || !payload.success) {
      toast(payload.error || "Action failed.");
      return;
    }
    toast("Member updated.");
    suiteState.selected.delete(id);
    await loadMembers();
    if (suiteState.member?.id === id) await openMember(id);
  });
}

function quickBan(id) {
  openConfirm(
    "Temporary ban (24h)",
    "Hide this member's profile and block ingestion for 24 hours. The ban lifts automatically at UTC expiry.",
    "Ban 24h",
    async () => {
      const { response, payload } = await api("/api/admin/bans", {
        method: "POST",
        body: JSON.stringify({ userId: id, mode: "TEMP", duration: "24h", reason: "quick ban from member directory" }),
      });
      if (!response.ok || !payload.success) {
        toast(payload.error || "Ban failed.");
        return;
      }
      toast("Member banned for 24h.");
      await loadSuite();
    }
  );
}

async function openMember(id) {
  const [detail, events] = await Promise.all([
    api(`/api/admin/members/detail?userId=${encodeURIComponent(id)}`),
    api(`/api/admin/members/events?userId=${encodeURIComponent(id)}`),
  ]);
  if (detail.response.status === 401) {
    showLogin("Session expired. Authenticate again.");
    return;
  }
  if (!detail.response.ok || !detail.payload.success) {
    toast(detail.payload.error || "Unable to load member.");
    return;
  }
  suiteState.member = detail.payload.member;
  suiteState.events = events.payload?.events || [];
  const member = suiteState.member;
  byId("member-dialog-title").textContent = member.displayName || "Member Profile";
  const detailRoot = byId("member-detail");
  detailRoot.replaceChildren();

  const add = (label, value) => {
    const section = el("div", "ops-detail-section");
    section.append(el("div", "ops-detail-label", label), el("div", "ops-detail-value", value || "—"));
    detailRoot.append(section);
  };

  add("Unique machine username", member.username || member.displayName);
  add("Public handle", member.displayName);
  add("Device hash (salted)", member.deviceHash);
  add("Hardware ban enforcement", member.hwidHash ? `LOCKED (HWID: ${member.hwidHash.slice(0, 14)}…)` : member.hwidChallengePending ? "CHALLENGE PENDING" : "Clean / Active");
  add("Network hash (ephemeral)", member.networkHash || "not recorded");
  add("OS / client", `${member.platform || "Desktop"} · ${member.clientVersion || "unknown"}`);
  add("Risk score", `${Number(member.riskScore) || 0} / 100`);
  add("First opt-in (UTC)", member.optInAt);
  add("Last sync (UTC)", member.lastActiveAt || member.lastEventAt);
  add("Total orbs", number(member.totalOrbs));
  add("Total emulated", `${Math.floor((Number(member.totalMinutes) || 0) / 60)}h ${(Number(member.totalMinutes) || 0) % 60}m`);
  add("Quests completed", number(member.totalQuests));
  add("Quests / day", detail.payload.questsPerDay || "0");
  const bans = detail.payload.bans || [];
  if (bans.length) {
    add("Active bans", bans.map((ban) => `${ban.mode}${ban.expires_at ? ` until ${shortDate(ban.expires_at)}` : ""}`).join(", "));
  }

  const timeline = el("div", "ops-detail-section");
  timeline.append(el("div", "ops-detail-label", `Quest event timeline (${suiteState.events.length})`));
  const list = el("div", "ops-timeline");
  if (suiteState.events.length === 0) {
    list.append(el("div", "ops-empty", "No quest events recorded."));
  } else {
    suiteState.events.forEach((event) => {
      const row = el("div", "ops-timeline-row");
      row.append(el("strong", "", event.game_name || "Quest"));
      row.append(el("span", "ops-mono", `APP ${event.game_id || "0"}`));
      row.append(el("span", "", `${event.duration_minutes}m · ${event.orbs_earned} orbs`));
      row.append(el("span", "ops-mono ops-subtle", shortDate(event.completed_at)));
      row.append(microButton("Revoke", "danger", () => void revokeEvent(event.id)));
      list.append(row);
    });
  }
  timeline.append(list);
  detailRoot.append(timeline);

  const actions = byId("member-actions");
  actions.replaceChildren();
  actions.append(microButton("Issue Hardware Ban", "danger", () => confirmMemberAction(member.id, "hwid_ban", "Issue Hardware Ban", "Deploy an on-demand hardware verification challenge to this runner's machine. The client will compute a salted hardware hash, acknowledge the ban ledger, and lock desktop execution.", "Issue HWID Ban")));
  actions.append(microButton("Sanitize Handle", "default", () => void memberAction("sanitize")));
  actions.append(microButton("Reset Stats to 0", "default", () => confirmMemberAction(member.id, "reset", "Reset stats", "Zero totals and delete all quest events for this member.", "Reset")));
  actions.append(microButton("Recalculate Totals", "default", () => void memberAction("recalculate")));
  actions.append(microButton("Export JSON", "secondary", () => void memberAction("export")));
  actions.append(microButton("Permanent Purge", "danger-ghost", () => confirmMemberAction(member.id, "purge", "Permanent GDPR purge", "Delete the public profile, quest history, telemetry, and moderation rows. Sanctioned ban hashes are retained only to prevent ban evasion.", "Purge")));
  showModal(byId("member-dialog"));
}

async function memberAction(action) {
  const member = suiteState.member;
  if (!member) return;
  if (action === "export") {
    const { response, payload } = await api("/api/admin/members/action", {
      method: "POST",
      body: JSON.stringify({ userId: member.id, action: "export" }),
    });
    if (!response.ok || !payload.success) {
      toast(payload.error || "Export failed.");
      return;
    }
    downloadFile(`lunarquest-member-${member.id}.json`, "application/json", JSON.stringify(payload, null, 2));
    toast("Member exported.");
    return;
  }
  const { response, payload } = await api("/api/admin/members/action", {
    method: "POST",
    body: JSON.stringify({ userId: member.id, action }),
  });
  if (!response.ok || !payload.success) {
    toast(payload.error || "Action failed.");
    return;
  }
  toast("Member updated.");
  await loadMembers();
  await openMember(member.id);
}

async function revokeEvent(eventId) {
  const member = suiteState.member;
  if (!member) return;
  const { response, payload } = await api("/api/admin/members/event/revoke", {
    method: "POST",
    body: JSON.stringify({ userId: member.id, eventId }),
  });
  if (!response.ok || !payload.success) {
    toast(payload.error || "Revoke failed.");
    return;
  }
  toast("Fraudulent event revoked and totals recalculated.");
  await openMember(member.id);
  await loadMembers();
}

function updateKillSwitches() {
  const cfg = suiteState.config;
  if (!cfg) return;
  const ksPause = byId("ks-pause-ingestion");
  const ksSupport = byId("ks-pause-support");
  const ksShadow = byId("ks-strict-shadow");
  const ksAds = byId("ks-ads-enabled");
  const ksThreshold = byId("ks-ad-threshold");
  const killswitchState = byId("killswitch-state");

  if (ksPause) ksPause.checked = Boolean(cfg.pauseLeaderboardIngestion);
  if (ksSupport) ksSupport.checked = Boolean(cfg.pauseSupportSubmissions);
  if (ksShadow) ksShadow.checked = Boolean(cfg.strictAutoShadowban);
  if (ksAds) ksAds.checked = Boolean(cfg.adsEnabled);
  if (ksThreshold) ksThreshold.value = cfg.adActivationUserThreshold || 10000;

  if (killswitchState) {
    const inLockdown = cfg.pauseLeaderboardIngestion || cfg.pauseSupportSubmissions;
    killswitchState.textContent = inLockdown ? "Lockdown" : "Live";
    killswitchState.className = inLockdown ? "ops-status-pill ops-status-pill--warn" : "ops-status-pill ops-status-pill--ok";
  }

  const blocked = byId("compliance-blocked");
  const features = byId("compliance-features");
  const notice = byId("compliance-notice");
  if (blocked) blocked.value = (cfg.blockedAppIds || []).join("\n");
  if (features) features.value = (cfg.disabledFeatures || []).join("\n");
  if (notice) notice.value = cfg.complianceNotice || "";
}

async function loadSuite() {
  try {
    const [cfg, members, bans, flags, audit, risk] = await Promise.all([
      api("/api/admin/config"),
      api(`/api/admin/members?${memberQueryString()}`),
      api("/api/admin/bans"),
      api("/api/admin/abuse/flags"),
      api("/api/admin/audit"),
      api("/api/admin/risk-queue"),
    ]);

    if (cfg.response?.status === 401) {
      showLogin("Session expired. Authenticate again.");
      return;
    }

    if (cfg.response?.ok && cfg.payload?.success) {
      suiteState.config = cfg.payload.config;
      state.release = {
        ...(state.release || {}),
        appVersion: suiteState.config?.appVersion,
        installerVersion: suiteState.config?.installerVersion,
        channel: suiteState.config?.channel,
      };
      state.catalog = {
        ...(state.catalog || {}),
        verifiedAt: suiteState.config?.catalogVerifiedAt,
        checksum: suiteState.config?.catalogChecksum,
      };
      renderOverview();
      renderRelease();
      updateKillSwitches();
    }
    if (members.response?.ok && members.payload?.success) suiteState.members = members.payload.members || [];
    if (bans.response?.ok && bans.payload?.success) suiteState.bans = bans.payload.bans || [];
    if (flags.response?.ok && flags.payload?.success) suiteState.flags = flags.payload.flags || [];
    if (audit.response?.ok && audit.payload?.success) suiteState.audit = audit.payload.logs || [];
    if (risk.response?.ok && risk.payload?.success) suiteState.risk = risk.payload.queue || [];
    renderMembers();
    renderAbuse();
    renderAudit();
    renderRisk();
  } catch (err) {
    console.error("loadSuite failed:", err);
  }
}

function riskTone(score) {
  if (score >= 85) return "danger";
  if (score >= 60) return "warn";
  return "muted";
}

function renderRisk() {
  const body = byId("risk-body");
  if (!body) return;
  body.replaceChildren();
  const rows = suiteState.risk || [];
  if (rows.length === 0) {
    const tr = el("tr");
    const td = el("td");
    td.colSpan = 6;
    td.append(el("div", "ops-empty", "No devices above the risk threshold."));
    tr.append(td);
    body.append(tr);
  } else {
    rows.forEach((row) => {
      const tr = el("tr");

      const runner = el("td");
      runner.append(el("span", "ops-mono", row.handle || row.id));
      if (row.subnetHash) {
        runner.append(el("span", "ops-mono ops-subtle", `subnet ${row.subnetHash.slice(0, 10)}…`));
      }
      if (row.clientVersion) runner.append(el("span", "ops-mono ops-subtle", `v${row.clientVersion}`));
      tr.append(runner);

      const riskCell = el("td", "num");
      riskCell.append(el("span", `ops-status-pill ops-status-pill--${riskTone(row.riskScore)}`, String(row.riskScore)));
      tr.append(riskCell);

      const evidence = el("td");
      if (row.evidence.length > 0) {
        row.evidence.forEach((code) => evidence.append(el("span", "ops-status-pill ops-status-pill--muted", code)));
      } else {
        evidence.append(el("span", "ops-subtle", "—"));
      }
      tr.append(evidence);

      tableCell(tr, String(row.clusterDevices || 0), "num ops-mono");

      const status = el("td");
      const statusTone =
        row.moderationStatus === "banned" ? "danger" : row.moderationStatus === "quarantined" ? "warn" : "ok";
      status.append(el("span", `ops-status-pill ops-status-pill--${statusTone}`, row.moderationStatus));
      tr.append(status);

      const actions = el("td", "ops-actions-cell");
      actions.append(microButton("Shadow", "secondary", () => confirmRisk(row, "shadow")));
      actions.append(microButton("Perm + Clawback", "danger", () => confirmRisk(row, "perm")));
      actions.append(microButton("HWID", "secondary", () => confirmRisk(row, "hwid")));
      if (row.subnetHash && Number(row.clusterDevices) > 1) {
        actions.append(microButton(`Sweep ${row.clusterDevices}`, "danger-ghost", () => confirmRisk(row, "cluster")));
      }
      tr.append(actions);
      body.append(tr);
    });
  }
  const count = byId("risk-count");
  if (count) count.textContent = `${rows.length} device${rows.length === 1 ? "" : "s"}`;
}

function confirmRisk(row, action) {
  const label = row.handle || row.id;
  if (action === "cluster") {
    openConfirm(
      "Sweep subnet cluster",
      `Shadow ban every device sharing the salted subnet ${row.subnetHash.slice(0, 10)}… (${row.clusterDevices} devices)?`,
      "Continue",
      () => {
        openConfirm(
          "Confirm cluster sweep",
          "Second confirmation. Every device on this subnet will be silently quarantined and hidden from the public board.",
          "Sweep Cluster",
          () => void runRiskAction(row, action),
          "This action is logged to the production D1 immutable ledger."
        );
      },
      "Two-step confirmation required."
    );
    return;
  }
  const titles = {
    shadow: "Shadow ban device",
    perm: "Permanent ban and clawback",
    hwid: "Issue hardware challenge",
  };
  openConfirm(
    titles[action] || "Apply enforcement",
    `Apply ${titles[action] || action} to ${label}?`,
    "Apply",
    () => void runRiskAction(row, action),
    action === "perm" ? "Fraudulent events and stats are deleted immediately." : ""
  );
}

async function runRiskAction(row, action) {
  const { response, payload } = await api("/api/admin/risk/action", {
    method: "POST",
    body: JSON.stringify({
      action,
      memberId: row.id,
      subnetHash: row.subnetHash,
      reason: `Mission Control ${action}`,
    }),
  });
  if (!response.ok || !payload.success) {
    toast(payload.error || "Enforcement failed.");
    return;
  }
  toast(payload.shadowed ? `${payload.shadowed} device(s) shadowed.` : "Enforcement applied.");
  await loadSuite();
}

function renderAbuse() {
  const bansBody = byId("bans-body");
  if (!bansBody) return;
  bansBody.replaceChildren();
  if (suiteState.bans.length === 0) {
    const tr = el("tr");
    const td = el("td");
    td.colSpan = 6;
    td.append(el("div", "ops-empty", "No active or recorded bans."));
    tr.append(td);
    bansBody.append(tr);
  } else {
    suiteState.bans.forEach((ban) => {
      const tr = el("tr");
      const modeTd = el("td");
      modeTd.append(el("span", `ops-status-pill ops-status-pill--${ban.mode === "PERM" ? "danger" : ban.mode === "TEMP" ? "warn" : "muted"}`, ban.mode));
      tr.append(modeTd);

      const target = el("td");
      if (ban.device_hash) target.append(el("span", "ops-mono", `Device: ${ban.device_hash.slice(0, 14)}…`));
      if (ban.network_hash) target.append(el("span", "ops-mono ops-subtle", `Network: ${ban.network_hash.slice(0, 14)}…`));
      if (!ban.device_hash && !ban.network_hash) target.append(el("span", "ops-mono", ban.user_id || "—"));
      tr.append(target);

      tableCell(tr, ban.reason);
      tableCell(tr, ban.mode === "TEMP" ? shortDate(ban.expires_at) : ban.mode === "PERM" ? "Permanent" : "Silent", "ops-mono");
      tableCell(tr, shortDate(ban.created_at), "ops-mono");

      const actions = el("td", "ops-actions-cell");
      if (Number(ban.active) === 1) actions.append(microButton("Lift Ban", "secondary", () => void liftBan(ban.id)));
      else actions.append(el("span", "ops-status-pill ops-status-pill--muted", "Lifted"));
      tr.append(actions);
      bansBody.append(tr);
    });
  }
  const bansCount = byId("bans-count");
  if (bansCount) bansCount.textContent = `${suiteState.bans.length} ban${suiteState.bans.length === 1 ? "" : "s"}`;

  const flagsBody = byId("flags-body");
  if (!flagsBody) return;
  flagsBody.replaceChildren();
  if (suiteState.flags.length === 0) {
    const tr = el("tr");
    const td = el("td");
    td.colSpan = 6;
    td.append(el("div", "ops-empty", "No automated abuse flags recorded."));
    tr.append(td);
    flagsBody.append(tr);
  } else {
    suiteState.flags.forEach((flag) => {
      const tr = el("tr");
      const kindTd = el("td");
      kindTd.append(el("span", "ops-platform-tag", flag.kind));
      tr.append(kindTd);

      tableCell(tr, flag.user_id ? `usr_${String(flag.user_id).slice(4, 12)}` : "—", "ops-mono");
      tableCell(tr, flag.detail);

      const riskTd = el("td", "num");
      const risk = Number(flag.risk_score || 0);
      riskTd.append(el("span", `ops-risk-badge ops-risk-badge--${risk >= 70 ? "danger" : risk >= 40 ? "warn" : "ok"}`, String(risk)));
      tr.append(riskTd);

      tableCell(tr, shortDate(flag.created_at), "ops-mono");

      const actions = el("td", "ops-actions-cell");
      if (Number(flag.resolved) === 1) actions.append(el("span", "ops-status-pill ops-status-pill--muted", "Resolved"));
      else actions.append(microButton("Resolve", "secondary", () => void resolveFlag(flag.id)));
      tr.append(actions);
      flagsBody.append(tr);
    });
  }
}

function renderAudit() {
  const body = byId("audit-body");
  if (!body) return;
  body.replaceChildren();
  if (suiteState.audit.length === 0) {
    const tr = el("tr");
    const td = el("td");
    td.colSpan = 4;
    td.append(el("div", "ops-empty", "No audit log entries recorded yet."));
    tr.append(td);
    body.append(tr);
    return;
  }
  suiteState.audit.forEach((log) => {
    const tr = el("tr");
    // 1. Timestamp
    const timeTd = el("td");
    timeTd.append(el("span", "ops-timestamp-chip", shortDate(log.created_at)));
    tr.append(timeTd);

    // 2. Action badge
    const actionTd = el("td");
    const actionStr = String(log.action || "");
    let tone = "default";
    if (actionStr.includes("login")) tone = log.detail?.includes("fail") || log.detail?.includes("lock") ? "danger" : "ok";
    else if (actionStr.includes("ban") || actionStr.includes("revoke") || actionStr.includes("purge") || actionStr.includes("erase")) tone = "danger";
    else if (actionStr.includes("config") || actionStr.includes("state")) tone = "warn";
    else if (actionStr.includes("catalog") || actionStr.includes("verify")) tone = "accent";
    actionTd.append(el("span", `ops-action-badge ops-action-badge--${tone}`, actionStr));
    tr.append(actionTd);

    // 3. Target / Actor
    const targetTd = el("td");
    targetTd.append(el("span", "ops-code-chip", log.target || log.actor || "admin"));
    tr.append(targetTd);

    // 4. Detail
    const detailTd = el("td", "ops-audit-detail");
    detailTd.textContent = log.detail || "—";
    tr.append(detailTd);

    body.append(tr);
  });
}

async function applyConfig(patch, message) {
  const { response, payload } = await api("/api/admin/config", { method: "POST", body: JSON.stringify(patch) });
  if (!response.ok || !payload.success) {
    toast(payload.error || "Config update failed.");
    return;
  }
  suiteState.config = payload.config;
  updateKillSwitches();
  toast(message || "Edge config updated.");
}

async function liftBan(id) {
  const { response, payload } = await api("/api/admin/bans/lift", { method: "POST", body: JSON.stringify({ id }) });
  if (!response.ok || !payload.success) {
    toast(payload.error || "Unable to lift ban.");
    return;
  }
  toast("Ban lifted.");
  await loadSuite();
}

async function resolveFlag(id) {
  const { response, payload } = await api("/api/admin/abuse/flags/resolve", { method: "POST", body: JSON.stringify({ id }) });
  if (!response.ok || !payload.success) {
    toast(payload.error || "Unable to resolve flag.");
    return;
  }
  toast("Flag resolved.");
  await loadSuite();
}

async function submitBan(event) {
  event.preventDefault();
  const target = byId("ban-target").value.trim();
  const mode = byId("ban-mode").value;
  const duration = byId("ban-duration").value;
  const reason = byId("ban-reason").value.trim();
  const status = byId("ban-status");
  if (!target || reason.length < 3) {
    if (status) status.textContent = "Enter a target and a reason of at least 3 characters.";
    return;
  }
  const body = target.startsWith("usr_")
    ? { userId: target, mode, duration, reason }
    : { deviceHash: target, mode, duration, reason };
  const { response, payload } = await api("/api/admin/bans", { method: "POST", body: JSON.stringify(body) });
  if (!response.ok || !payload.success) {
    if (status) status.textContent = payload.error || "Ban failed.";
    return;
  }
  if (status) status.textContent = `Ban applied successfully (${mode}).`;
  byId("ban-target").value = "";
  byId("ban-reason").value = "";
  await loadSuite();
}

function bulkBan() {
  const ids = [...suiteState.selected];
  if (ids.length === 0) return;
  openConfirm(
    "Bulk ban & wipe scores",
    `Permanently ban ${ids.length} member${ids.length === 1 ? "" : "s"}, wipe their scores, and hide their profiles.`,
    "Ban & wipe",
    async () => {
      const { response, payload } = await api("/api/admin/bans/bulk", {
        method: "POST",
        body: JSON.stringify({ userIds: ids, mode: "PERM", reason: "bulk moderation from member directory" }),
      });
      if (!response.ok || !payload.success) {
        toast(payload.error || "Bulk ban failed.");
        return;
      }
      suiteState.selected.clear();
      updateBulkBan();
      toast(`Banned and wiped ${payload.banned || ids.length} members.`);
      await loadSuite();
    }
  );
}

function panicRevoke() {
  openConfirm(
    "Revoke every admin session",
    "This invalidates all admin cookies, including this one, and increments the D1 session epoch. You must sign in again.",
    "Revoke all",
    async () => {
      const { response } = await api("/api/admin/sessions/revoke-all", { method: "POST" });
      if (response.ok) showLogin("All admin sessions revoked. Sign in again.");
      else toast("Panic revoke failed.");
    }
  );
}

async function exportSnapshot() {
  const { response, payload } = await api("/api/admin/snapshot");
  if (!response.ok || !payload.success) {
    toast(payload.error || "Snapshot failed.");
    return;
  }
  downloadFile("lunarquest-d1-snapshot.json", "application/json", JSON.stringify(payload.snapshot, null, 2));
  toast("D1 snapshot exported.");
}

async function verifyCatalog() {
  const { response, payload } = await api("/api/admin/catalog/verify", { method: "POST" });
  if (!response.ok || !payload.success) {
    toast(payload.error || "Catalog verification failed.");
    return;
  }
  toast("Catalog verified and timestamped.");
  await loadSuite();
}

const baseSetSection = setSection;
setSection = function (section) {
  baseSetSection(section);
  if (section === "members") renderMembers();
  if (section === "abuse") renderAbuse();
  if (section === "audit") renderAudit();
  if (section === "risk") renderRisk();
  if (section === "overview") updateKillSwitches();
};

const baseShowDashboard = showDashboard;
showDashboard = function () {
  baseShowDashboard();
  const panic = byId("panic-revoke-top");
  if (panic) panic.hidden = false;
};

const baseLoadAll = loadAll;
loadAll = async function () {
  await baseLoadAll();
  await loadSuite();
};

byId("members-refresh")?.addEventListener("click", () => void loadMembers());
byId("abuse-refresh")?.addEventListener("click", () => void loadSuite());
byId("audit-refresh")?.addEventListener("click", () => void loadSuite());
byId("members-bulk-ban")?.addEventListener("click", bulkBan);
byId("member-select-all")?.addEventListener("change", (event) => {
  if (event.target.checked) suiteState.members.forEach((member) => suiteState.selected.add(member.id));
  else suiteState.selected.clear();
  renderMembers();
});
byId("member-search")?.addEventListener("input", (event) => {
  suiteState.query = event.target.value.trim();
  window.clearTimeout(suiteState.timer);
  suiteState.timer = window.setTimeout(() => void loadMembers(), 180);
});
byId("member-sort")?.addEventListener("change", (event) => {
  suiteState.sort = event.target.value;
  void loadMembers();
});
document.querySelectorAll("[data-member-status]").forEach((button) => {
  button.addEventListener("click", () => {
    suiteState.status = button.dataset.memberStatus;
    document.querySelectorAll("[data-member-status]").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
    void loadMembers();
  });
});
document.querySelectorAll("[data-member-os]").forEach((button) => {
  button.addEventListener("click", () => {
    suiteState.os = button.dataset.memberOs;
    document.querySelectorAll("[data-member-os]").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
    void loadMembers();
  });
});
byId("ban-form")?.addEventListener("submit", (event) => void submitBan(event));
byId("panic-revoke-top")?.addEventListener("click", panicRevoke);
byId("snapshot-export")?.addEventListener("click", () => void exportSnapshot());
byId("killswitch-verify")?.addEventListener("click", () => void verifyCatalog());
byId("ks-pause-ingestion")?.addEventListener("change", (event) =>
  void applyConfig({ pauseIngestion: event.target.checked }, event.target.checked ? "Leaderboard ingestion paused." : "Leaderboard ingestion resumed.")
);
byId("ks-pause-support")?.addEventListener("change", (event) =>
  void applyConfig({ pauseSupport: event.target.checked }, event.target.checked ? "Support submissions paused." : "Support submissions resumed.")
);
byId("ks-strict-shadow")?.addEventListener("change", (event) =>
  void applyConfig({ strictAutoShadowban: event.target.checked }, event.target.checked ? "Strict auto-shadowban enabled." : "Strict auto-shadowban disabled.")
);
byId("ks-ads-enabled")?.addEventListener("change", (event) =>
  void applyConfig({ adsEnabled: event.target.checked }, event.target.checked ? "Sponsored mini-ad slot enabled." : "Sponsored mini-ad slot disabled.")
);
byId("ks-ad-threshold")?.addEventListener("change", (event) =>
  void applyConfig({ adActivationUserThreshold: Number(event.target.value) || 0 }, "Ad activation runner threshold updated.")
);

async function init() {
  try {
    window.scrollTo(0, 0);
    const { response } = await api("/api/admin/session");
    if (response && response.ok) {
      showDashboard();
      try {
        await loadAll();
      } catch (err) {
        console.error("loadAll failed during init:", err);
      }
    } else {
      showLogin();
    }
  } catch (err) {
    console.error("init failed:", err);
    showLogin();
  }
}

window.addEventListener("error", (event) => {
  console.error("Unhandled client error in Mission Control:", event.error || event.message);
});
window.addEventListener("unhandledrejection", (event) => {
  console.error("Unhandled rejection in Mission Control:", event.reason);
});

init();
