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
  overview: ["Overview", "Mission overview."],
  support: ["Support desk", "Triage queue."],
  moderation: ["Integrity", "Moderation ledger."],
  catalog: ["Catalog", "Edge mirror verification."],
  release: ["Release", "Version surfaces."],
};

function csrfToken() {
  const match = document.cookie.match(/(?:^|;\s*)lunar_admin_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}

async function api(path, options = {}) {
  const method = options.method || "GET";
  const response = await fetch(path, {
    credentials: "same-origin",
    cache: "no-store",
    ...options,
    headers: {
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(method !== "GET" && method !== "HEAD" ? { "X-CSRF-Token": csrfToken() } : {}),
      ...(options.headers || {}),
    },
  });
  const payload = await response.json().catch(() => ({}));
  return { response, payload };
}

function setHeaderState(label, authenticated = false) {
  elements.headerState.dataset.state = authenticated ? "authenticated" : "restricted";
  const text = elements.headerState.querySelector("span:last-child");
  if (text) text.textContent = label;
}

function toast(message) {
  document.querySelector(".ad-toast")?.remove();
  const node = document.createElement("div");
  node.className = "ad-toast";
  node.setAttribute("role", "status");
  node.textContent = message;
  document.body.append(node);
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => node.remove(), 3200);
}

function showLogin(message = "") {
  window.scrollTo(0, 0);
  elements.dashboard.hidden = true;
  elements.loginView.hidden = false;
  elements.password.value = "";
  elements.loginStatus.textContent = message;
  setHeaderState("RESTRICTED", false);
  elements.paletteOpen.hidden = true;
  elements.logout.hidden = true;
  elements.footerState.textContent = "Restricted / no data loaded";
  elements.footerSync.textContent = "Awaiting authentication";
  elements.password.focus();
}

function showDashboard() {
  window.scrollTo(0, 0);
  elements.loginView.hidden = true;
  elements.dashboard.hidden = false;
  elements.paletteOpen.hidden = false;
  elements.logout.hidden = false;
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
  elements.sectionKicker.textContent = sectionCopy[section][0];
  elements.sectionTitle.textContent = sectionCopy[section][1];
  if (section === "support") renderSupport();
  if (section === "moderation") renderModeration();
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
  elements.healthStatus.textContent = health ? "Connected" : "Connecting";
  elements.healthLatency.textContent = health ? `${health.latencyMs} ms` : "—";
  elements.healthRows.textContent = `${number(counts.users)} / ${number(counts.events)}`;
  elements.healthSupport.textContent = number(counts.openSupport);
  elements.healthBanned.textContent = number(counts.banned);
  elements.healthSync.textContent = health ? "D1 response verified" : "Awaiting edge response";
  elements.railStatus.textContent = health ? "D1 connected" : "Connecting to D1";
  elements.railLatency.textContent = health ? `${health.latencyMs} ms` : "— ms";

  const release = state.release;
  elements.releaseAppSummary.textContent = shortVersion(release?.appVersion);
  elements.releaseInstallerSummary.textContent = shortVersion(release?.installerVersion);
  elements.releaseLedgerSummary.textContent = data?.leaderboardStatus === "live" ? "Live" : "In build";
  elements.releaseCatalogSummary.textContent = state.catalog?.verifiedAt ? "Verified" : "Not verified";
  elements.releaseChannelPill.textContent = release?.channel || "stable";
  elements.ledgerControlState.textContent = data?.leaderboardStatus === "live" ? "Live" : "In build";

  elements.stateButtons.forEach((button) => {
    button.dataset.active = String(button.dataset.state === data?.leaderboardStatus);
    button.setAttribute("aria-pressed", String(button.dataset.state === data?.leaderboardStatus));
  });

  elements.stateNote.textContent =
    data?.leaderboardStatus === "live"
      ? "Public standings are live. Every row still requires an opt-in completion."
      : "Public totals are available. The standings table remains gated by the in-build state and opt-in ingestion.";

  elements.supportPreview.replaceChildren();
  const preview = state.support.slice(0, 4);
  if (preview.length === 0) {
    elements.supportPreview.append(el("div", "ad-empty", "No support requests have reached the queue."));
  } else {
    preview.forEach((request) => {
      const row = el("div", "ad-mini-row");
      row.append(el("strong", "", `${request.ticket_id} / ${request.title}`));
      row.append(el("span", "", request.status));
      elements.supportPreview.append(row);
    });
  }

  elements.moderationPreview.replaceChildren();
  const flagged = (data?.users || []).filter((user) => Number(user.flagged) === 1 || user.moderation_status === "banned").slice(0, 4);
  if (flagged.length === 0) {
    elements.moderationPreview.append(el("div", "ad-empty", "No flagged or banned records in the current ledger."));
  } else {
    flagged.forEach((user) => {
      const row = el("div", "ad-mini-row");
      row.append(el("strong", "", user.display_name));
      row.append(el("span", "", user.moderation_status === "banned" ? "banned" : "review"));
      elements.moderationPreview.append(row);
    });
  }

  elements.footerState.textContent = "Authenticated / edge control";
  elements.footerSync.textContent = state.health ? `Synced ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : "Awaiting sync";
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
  elements.supportSync.textContent = `Counts / open ${state.supportCounts.open || 0} · triaged ${state.supportCounts.triaged || 0} · resolved ${state.supportCounts.resolved || 0} · spam ${state.supportCounts.spam || 0}`;

  if (filtered.length === 0) {
    const row = el("tr");
    const cell = el("td");
    cell.colSpan = 7;
    cell.append(el("div", "ad-empty", state.supportFilter === "open" ? "The open queue is clear." : "No requests match this filter."));
    row.append(cell);
    elements.supportBody.append(row);
  } else {
    filtered.forEach((request) => {
      const row = el("tr");
      row.dataset.status = request.status;
      const checkCell = el("td", "check");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.className = "ad-check";
      checkbox.checked = state.selectedSupport.has(request.id);
      checkbox.setAttribute("aria-label", `Select ${request.ticket_id}`);
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) state.selectedSupport.add(request.id);
        else state.selectedSupport.delete(request.id);
        updateBulkState();
      });
      checkCell.append(checkbox);
      row.append(checkCell, el("td", "ad-ticket", request.ticket_id), el("td", "ad-type", request.type === "game_request" ? "Game request" : "Bug report"));
      const titleCell = el("td");
      const title = el("div", "ad-table-title");
      title.append(el("strong", "", request.title || "Untitled report"), el("span", "", `${request.platform || "unknown"} / ${shortDate(request.created_at)}`));
      titleCell.append(title);
      row.append(titleCell);
      row.append(el("td", "", request.platform || "unknown"));
      const status = el("span", "ad-status", request.status);
      status.dataset.status = request.status;
      row.append(el("td").appendChild(status).parentElement);
      const openCell = el("td");
      const open = el("button", "ad-action-btn", "Open");
      open.type = "button";
      open.addEventListener("click", () => openSupport(request.id));
      openCell.append(open);
      row.append(openCell);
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
  elements.moderationCount.textContent = `${users.length} record${users.length === 1 ? "" : "s"} / ${users.filter((user) => Number(user.flagged) === 1).length} flagged`;
  if (users.length === 0) {
    const row = el("tr");
    const cell = el("td");
    cell.colSpan = 8;
    cell.append(el("div", "ad-empty", "No community records have been created yet."));
    row.append(cell);
    elements.moderationBody.append(row);
    return;
  }
  users.forEach((user) => {
    const row = el("tr");
    row.dataset.flagged = String(Number(user.flagged) === 1);
    row.dataset.banned = String(user.moderation_status === "banned");

    const runner = el("td");
    const title = el("div", "ad-table-title");
    title.append(el("strong", "", user.display_name), el("span", "", `usr_${String(user.id).slice(4, 12)}`));
    runner.append(title);
    row.append(runner, el("td", "", user.platform || "Desktop"), el("td", "num", number(user.total_quests)), el("td", "num", number(user.total_orbs)), el("td", "num", number(user.active_days)));
    row.append(el("td", "", Number(user.flagged) === 1 ? "Review" : "Within bounds"));
    const status = el("span", "ad-status", user.moderation_status === "banned" ? "banned" : "active");
    status.dataset.status = user.moderation_status === "banned" ? "banned" : "active";
    row.append(el("td").appendChild(status).parentElement);

    const actions = el("td");
    const buttons = el("div", "ad-actions");
    const ban = el("button", "ad-action-btn", user.moderation_status === "banned" ? "Restore" : "Ban");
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
    const reset = el("button", "ad-action-btn", "Reset");
    reset.type = "button";
    reset.addEventListener("click", () => {
      confirmAction(
        "Reset record totals",
        `Reset ${user.display_name}'s public totals and delete every associated quest event? The profile stays in D1.`,
        "Reset record",
        () => moderate(user.id, "reset")
      );
    });
    const erase = el("button", "ad-action-btn ad-action-btn--danger", "Erase");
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
    const row = el("div", "ad-catalog-row");
    row.append(el("strong", "", game.name), el("span", "", game.category || "Uncategorized"), el("code", "", game.id), el("span", "", game.reward || "—"));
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

async function loadAll() {
  if (state.loading) return;
  state.loading = true;
  elements.refresh.disabled = true;
  try {
    const [data, support, health, catalog, release] = await Promise.all([
      api("/api/admin/data"),
      api("/api/admin/support?status=all&limit=200"),
      api("/api/admin/health"),
      api("/api/admin/catalog"),
      api("/api/admin/release"),
    ]);
    if ([data, support, health, catalog, release].some((result) => result.response.status === 401)) {
      showLogin("Session expired. Authenticate again.");
      return;
    }
    if (!data.response.ok || !data.payload.success) throw new Error(data.payload.error || "Unable to load mission control.");
    state.data = data.payload;
    state.support = support.response.ok && support.payload.success ? support.payload.requests || [] : [];
    state.supportCounts = Object.fromEntries((support.payload.counts || []).map((row) => [row.status, Number(row.count) || 0]));
    state.health = health.response.ok && health.payload.success ? health.payload : null;
    state.catalog = catalog.response.ok && catalog.payload.success ? catalog.payload : null;
    state.release = release.response.ok && release.payload.success ? release.payload : null;
    state.selectedSupport.clear();
    renderAll();
    setSection(state.section);
  } catch (error) {
    toast(error.message || "Unable to load mission control.");
    elements.footerSync.textContent = "Edge response failed";
  } finally {
    state.loading = false;
    elements.refresh.disabled = false;
  }
}

function openSupport(id) {
  const request = state.support.find((item) => item.id === id);
  if (!request) return;
  state.supportDetail = request;
  elements.supportDialogTitle.textContent = request.ticket_id;
  elements.supportDetail.replaceChildren();
  const add = (label, value) => {
    const section = el("div", "ad-detail-section");
    section.append(el("div", "ad-detail-label", label), el("div", "ad-detail-value", value || "—"));
    elements.supportDetail.append(section);
  };
  add("Request", request.title);
  add("Description", request.description);
  add("Contact", request.contact || "Not provided");
  add("Platform", `${request.platform || "unknown"} / ${request.arch || "unknown"}`);
  add("Created", shortDate(request.created_at));
  if (request.application_id) {
    const section = el("div", "ad-detail-section");
    section.append(el("div", "ad-detail-label", "Discord application ID"));
    const row = el("div", "ad-copy-row");
    row.append(el("code", "", request.application_id));
    const copy = el("button", "ad-action-btn", "Copy");
    copy.type = "button";
    copy.addEventListener("click", () => void copyText(request.application_id, "Application ID copied."));
    row.append(copy);
    section.append(row);
    elements.supportDetail.append(section);
  }
  if (request.executable_name) {
    const section = el("div", "ad-detail-section");
    section.append(el("div", "ad-detail-label", "Reported executable"));
    const row = el("div", "ad-copy-row");
    row.append(el("code", "", request.executable_name));
    const copy = el("button", "ad-action-btn", "Copy");
    copy.type = "button";
    copy.addEventListener("click", () => void copyText(request.executable_name, "Executable copied."));
    row.append(copy);
    section.append(row);
    elements.supportDetail.append(section);
  }
  showModal(elements.supportDialog);
}

function showModal(dialog) {
  if (!dialog || dialog.open) return;
  dialog._returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  dialog.showModal();
}

async function copyText(value, message) {
  try {
    await navigator.clipboard.writeText(value);
    toast(message);
  } catch {
    toast("Clipboard permission denied.");
  }
}

function openConfirm(title, copy, confirmLabel, action, warning = "This action is written to the production D1 ledger.") {
  state.confirmAction = action;
  elements.confirmTitle.textContent = title;
  elements.confirmCopy.textContent = copy;
  elements.confirmWarning.textContent = warning;
  elements.confirmAction.textContent = confirmLabel;
  showModal(elements.confirmDialog);
}

async function moderate(userId, action) {
  const { response, payload } = await api("/api/admin/moderation", {
    method: "POST",
    body: JSON.stringify({ userId, action, reason: "Manual mission-control review" }),
  });
  if (!response.ok || !payload.success) {
    toast(payload.error || "Moderation action failed.");
    return;
  }
  toast(action === "erase" ? "Record erased." : action === "reset" ? "Record totals reset." : action === "ban" ? "Record banned from public standings." : "Record restored.");
  await loadAll();
}

async function updateSupport(ids, status) {
  if (!ids.length) return;
  const { response, payload } = await api("/api/admin/support", {
    method: "POST",
    body: JSON.stringify({ ids, status }),
  });
  if (!response.ok || !payload.success) {
    toast(payload.error || "Support update failed.");
    return;
  }
  toast(`${ids.length} request${ids.length === 1 ? "" : "s"} marked ${status}.`);
  state.selectedSupport.clear();
  await loadAll();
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

function openPalette() {
  elements.paletteInput.value = "";
  buildPalette("");
  showModal(elements.paletteDialog);
  elements.paletteInput.focus();
}

function paletteActions() {
  return [
    { label: "Overview", detail: "Mission overview", icon: "#i-overview", run: () => setSection("overview"), key: "⌘1" },
    { label: "Support & game requests", detail: "Triage queue", icon: "#i-support", run: () => setSection("support"), key: "⌘2" },
    { label: "Leaderboard moderation", detail: "Integrity controls", icon: "#i-shield", run: () => setSection("moderation"), key: "⌘3" },
    { label: "Detectable catalog", detail: "Verify edge mirror", icon: "#i-catalog", run: () => setSection("catalog"), key: "⌘4" },
    { label: "Release configuration", detail: "Version surfaces", icon: "#i-release", run: () => setSection("release"), key: "⌘5" },
    { label: "Refresh all data", detail: "Query D1 and edge endpoints", icon: "#i-refresh", run: () => void loadAll(), key: "" },
    { label: "Export JSON", detail: "Download current operations data", icon: "#i-download", run: exportJson, key: "" },
    { label: "Export CSV", detail: "Download community rows", icon: "#i-download", run: exportCsv, key: "" },
    { label: "Lock session", detail: "Sign out on this browser", icon: "#i-lock", run: () => void logout(), key: "" },
  ];
}

function buildPalette(query) {
  const normalized = query.toLowerCase();
  state.paletteActions = paletteActions().filter((action) => `${action.label} ${action.detail}`.toLowerCase().includes(normalized));
  state.paletteIndex = 0;
  elements.paletteList.replaceChildren();
  if (!state.paletteActions.length) {
    elements.paletteList.append(el("div", "ad-empty", "No matching action."));
    return;
  }
  state.paletteActions.forEach((action, index) => {
    const option = el("button", "ad-palette-option");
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
  const options = [...elements.paletteList.querySelectorAll(".ad-palette-option")];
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

// WCAG 2.4.3: return focus to the exact trigger when any admin modal closes.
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
  elements.loginBtn.textContent = "Verifying";
  elements.loginStatus.textContent = "Verifying edge session";
  try {
    const { response, payload } = await api("/api/admin/login", {
      method: "POST",
      body: JSON.stringify({ password }),
    });
    if (!response.ok || !payload.success) {
      throw new Error(response.status === 429 ? "Too many attempts. Try again later." : "Invalid credentials.");
    }
    elements.password.value = "";
    showDashboard();
    await loadAll();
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
elements.releaseForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  elements.releaseSave.disabled = true;
  elements.releaseStatus.textContent = "Saving version config";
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
  if (modifier && /^[1-5]$/.test(event.key) && !elements.dashboard.hidden) {
    event.preventDefault();
    setSection(["overview", "support", "moderation", "catalog", "release"][Number(event.key) - 1]);
  }
});
elements.confirmAction.addEventListener("click", async () => {
  const action = state.confirmAction;
  state.confirmAction = null;
  elements.confirmDialog.close();
  if (action) await action();
});
document.querySelectorAll("[data-spotlight]").forEach((surface) => {
  surface.addEventListener("pointermove", (event) => {
    const rect = surface.getBoundingClientRect();
    surface.style.setProperty("--mx", `${event.clientX - rect.left}px`);
    surface.style.setProperty("--my", `${event.clientY - rect.top}px`);
  });
});

async function init() {
  const { response } = await api("/api/admin/session");
  if (response.ok) {
    showDashboard();
    await loadAll();
  } else {
    showLogin();
  }
}

init();
