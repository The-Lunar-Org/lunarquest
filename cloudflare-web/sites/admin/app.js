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
    elements.supportPreview.append(el("div", "ops-empty", "No support requests have reached the queue."));
  } else {
    preview.forEach((request) => {
      const row = el("div", "ops-mini-row");
      row.append(el("strong", "", `${request.ticket_id} / ${request.title}`));
      row.append(el("span", "", request.status));
      elements.supportPreview.append(row);
    });
  }

  elements.moderationPreview.replaceChildren();
  const flagged = (data?.users || []).filter((user) => Number(user.flagged) === 1 || user.moderation_status === "banned").slice(0, 4);
  if (flagged.length === 0) {
    elements.moderationPreview.append(el("div", "ops-empty", "No flagged or banned records in the current ledger."));
  } else {
    flagged.forEach((user) => {
      const row = el("div", "ops-mini-row");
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
    cell.append(el("div", "ops-empty", state.supportFilter === "open" ? "The open queue is clear." : "No requests match this filter."));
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
      row.append(checkCell, el("td", "ops-ticket", request.ticket_id), el("td", "ops-type", request.type === "game_request" ? "Game request" : "Bug report"));
      const titleCell = el("td");
      const title = el("div", "ops-table-title");
      title.append(el("strong", "", request.title || "Untitled report"), el("span", "", `${request.platform || "unknown"} / ${shortDate(request.created_at)}`));
      titleCell.append(title);
      row.append(titleCell);
      row.append(el("td", "", request.platform || "unknown"));
      const status = el("span", "ops-status", request.status);
      status.dataset.status = request.status;
      row.append(el("td").appendChild(status).parentElement);
      const openCell = el("td");
      const open = el("button", "ops-action-btn", "Open");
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
    title.append(el("strong", "", user.display_name), el("span", "", `usr_${String(user.id).slice(4, 12)}`));
    runner.append(title);
    row.append(runner, el("td", "", user.platform || "Desktop"), el("td", "num", number(user.total_quests)), el("td", "num", number(user.total_orbs)), el("td", "num", number(user.active_days)));
    row.append(el("td", "", Number(user.flagged) === 1 ? "Review" : "Within bounds"));
    const status = el("span", "ops-status", user.moderation_status === "banned" ? "banned" : "active");
    status.dataset.status = user.moderation_status === "banned" ? "banned" : "active";
    row.append(el("td").appendChild(status).parentElement);

    const actions = el("td");
    const buttons = el("div", "ops-actions");
    const ban = el("button", "ops-action-btn", user.moderation_status === "banned" ? "Restore" : "Ban");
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
    const reset = el("button", "ops-action-btn", "Reset");
    reset.type = "button";
    reset.addEventListener("click", () => {
      confirmAction(
        "Reset record totals",
        `Reset ${user.display_name}'s public totals and delete every associated quest event? The profile stays in D1.`,
        "Reset record",
        () => moderate(user.id, "reset")
      );
    });
    const erase = el("button", "ops-action-btn ops-action-btn--danger", "Erase");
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
    const row = el("div", "ops-catalog-row");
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
    if ([data, support, health, catalog, release].some((result) => result.response?.status === 401)) {
      showLogin("Session expired. Authenticate again.");
      return;
    }
    if (!data.response?.ok || !data.payload?.success) {
      throw new Error(data.payload?.error || "Unable to load mission control data.");
    }
    state.data = data.payload;
    state.support = support.response?.ok && support.payload?.success ? support.payload.requests || [] : [];
    state.supportCounts = Object.fromEntries((support.payload?.counts || []).map((row) => [row.status, Number(row.count) || 0]));
    state.health = health.response?.ok && health.payload?.success ? health.payload : null;
    state.catalog = catalog.response?.ok && catalog.payload?.success ? catalog.payload : null;
    state.release = release.response?.ok && release.payload?.success ? release.payload : null;
    state.selectedSupport.clear();
    renderAll();
    setSection(state.section);
  } catch (error) {
    console.error("loadAll error:", error);
    toast(error.message || "Unable to load mission control.");
    if (elements.footerSync) elements.footerSync.textContent = "Edge response failed";
    // Fallback: render available sections so screen is never blank
    renderAll();
    setSection(state.section);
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
    const section = el("div", "ops-detail-section");
    section.append(el("div", "ops-detail-label", label), el("div", "ops-detail-value", value || "—"));
    elements.supportDetail.append(section);
  };
  add("Request", request.title);
  add("Description", request.description);
  add("Contact", request.contact || "Not provided");
  add("Platform", `${request.platform || "unknown"} / ${request.arch || "unknown"}`);
  add("Created", shortDate(request.created_at));
  if (request.application_id) {
    const section = el("div", "ops-detail-section");
    section.append(el("div", "ops-detail-label", "Discord application ID"));
    const row = el("div", "ops-copy-row");
    row.append(el("code", "", request.application_id));
    const copy = el("button", "ops-action-btn", "Copy");
    copy.type = "button";
    copy.addEventListener("click", () => void copyText(request.application_id, "Application ID copied."));
    row.append(copy);
    section.append(row);
    elements.supportDetail.append(section);
  }
  if (request.executable_name) {
    const section = el("div", "ops-detail-section");
    section.append(el("div", "ops-detail-label", "Reported executable"));
    const row = el("div", "ops-copy-row");
    row.append(el("code", "", request.executable_name));
    const copy = el("button", "ops-action-btn", "Copy");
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
    elements.paletteList.append(el("div", "ops-empty", "No matching action."));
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
  if (modifier && /^[1-8]$/.test(event.key) && !elements.dashboard.hidden) {
    event.preventDefault();
    setSection(["overview", "members", "abuse", "audit", "support", "moderation", "catalog", "release"][Number(event.key) - 1]);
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

/* ================= Mission Control suite: members, bans, audit ================= */
const suiteState = {
  config: null,
  members: [],
  bans: [],
  flags: [],
  audit: [],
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

sectionCopy.members = ["Members & telemetry", "Member directory."];
sectionCopy.abuse = ["Abuse & bans", "Bans & enforcement."];
sectionCopy.audit = ["Audit log", "Immutable trail."];

function memberStatus(member) {
  if (member.banMode) {
    return { label: `${member.banMode.toLowerCase()}-banned`, tone: member.banMode === "SHADOW" ? "muted" : "danger" };
  }
  if (member.flagged || Number(member.riskScore) >= 70) return { label: "flagged", tone: "warn" };
  return { label: "active", tone: "ok" };
}

function textButton(label, onClick) {
  const button = el("button", "ops-text-btn", label);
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
    const td = el("td", "ops-empty", "No members match the current filters.");
    td.colSpan = 10;
    tr.append(td);
    body.append(tr);
  } else {
    members.forEach((member) => {
      const tr = el("tr");
      selectCell(tr, member.id, suiteState.selected.has(member.id), `Select ${member.displayName}`);
      const status = memberStatus(member);
      const statusTd = el("td");
      statusTd.append(el("span", `ops-status-badge ops-status-badge--${status.tone}`, status.label));
      tr.append(statusTd);
      const handleTd = el("td");
      handleTd.append(el("strong", "", member.displayName || "Runner"));
      handleTd.append(el("span", "ops-mono ops-subtle", member.deviceHash ? `${member.deviceHash.slice(0, 12)}…` : "no hash"));
      tr.append(handleTd);
      const osTd = el("td");
      osTd.append(el("span", "", member.platform || "Desktop"));
      osTd.append(el("span", "ops-mono ops-subtle", member.clientVersion || "unknown"));
      tr.append(osTd);
      tableCell(tr, number(member.totalOrbs), "num");
      const minutes = Number(member.totalMinutes) || 0;
      tableCell(tr, `${Math.floor(minutes / 60)}h ${minutes % 60}m`, "num ops-mono");
      tableCell(tr, number(member.totalQuests), "num");
      const riskTd = el("td", "num");
      const risk = Number(member.riskScore) || 0;
      riskTd.append(el("span", `ops-status-badge ops-status-badge--${risk >= 70 ? "danger" : risk >= 40 ? "warn" : "ok"}`, String(risk)));
      tr.append(riskTd);
      tableCell(tr, shortDate(member.lastActiveAt || member.lastEventAt), "ops-mono");
      const actions = el("td", "ops-actions-cell");
      actions.append(textButton("Inspect", () => void openMember(member.id)));
      actions.append(textButton("Flag", () => confirmMemberAction(member.id, "flag", "Flag member", "Mark this member as flagged for manual review.", "Flag")));
      actions.append(textButton("Ban", () => quickBan(member.id)));
      actions.append(textButton("Reset", () => confirmMemberAction(member.id, "reset", "Reset stats", "Delete this member's quest events and zero all totals.", "Reset")));
      actions.append(textButton("Purge", () => confirmMemberAction(member.id, "purge", "Permanent GDPR purge", "Delete the public profile, quest history, telemetry, and moderation rows.", "Purge")));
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
  byId("member-dialog-title").textContent = member.displayName || "Member";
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
  add("Hardware ban enforcement", member.hwidHash ? `LOCKED (HWID: ${member.hwidHash.slice(0, 12)}…)` : member.hwidChallengePending ? "CHALLENGE PENDING" : "Clean / Active");
  add("Network hash (ephemeral)", member.networkHash || "not recorded");
  add("OS / client", `${member.platform || "Desktop"} / ${member.clientVersion || "unknown"}`);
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
      row.append(el("span", "", `${event.duration_minutes}m / ${event.orbs_earned} orbs`));
      row.append(el("span", "ops-mono ops-subtle", shortDate(event.completed_at)));
      row.append(textButton("Revoke", () => void revokeEvent(event.id)));
      list.append(row);
    });
  }
  timeline.append(list);
  detailRoot.append(timeline);

  const actions = byId("member-actions");
  actions.replaceChildren();
  actions.append(textButton("Issue Hardware Ban", () => confirmMemberAction(member.id, "hwid_ban", "Issue Hardware Ban", "Deploy an on-demand hardware verification challenge to this runner's machine. The client will compute a salted hardware hash, acknowledge the ban ledger, and lock desktop execution.", "Issue HWID Ban")));
  actions.append(textButton("Sanitize Offensive Handle", () => void memberAction("sanitize")));
  actions.append(textButton("Reset Stats to 0", () => confirmMemberAction(member.id, "reset", "Reset stats", "Zero totals and delete all quest events for this member.", "Reset")));
  actions.append(textButton("Recalculate Verified Totals", () => void memberAction("recalculate")));
  actions.append(textButton("Export Member JSON", () => void memberAction("export")));
  actions.append(textButton("Permanent GDPR Purge", () => confirmMemberAction(member.id, "purge", "Permanent GDPR purge", "Delete the public profile, quest history, telemetry, and moderation rows. Sanctioned ban hashes are retained only to prevent ban evasion.", "Purge")));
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
  await loadSuite();
}

function renderAbuse() {
  const bansBody = byId("bans-body");
  if (!bansBody) return;
  bansBody.replaceChildren();
  if (suiteState.bans.length === 0) {
    const tr = el("tr");
    const td = el("td", "ops-empty", "No bans recorded.");
    td.colSpan = 6;
    tr.append(td);
    bansBody.append(tr);
  } else {
    suiteState.bans.forEach((ban) => {
      const tr = el("tr");
      tableCell(tr, ban.mode, "ops-mono");
      const target = el("td");
      if (ban.device_hash) target.append(el("span", "ops-mono", `D:${ban.device_hash.slice(0, 14)}…`));
      if (ban.network_hash) target.append(el("span", "ops-mono ops-subtle", `N:${ban.network_hash.slice(0, 14)}…`));
      tr.append(target);
      tableCell(tr, ban.reason);
      tableCell(tr, ban.mode === "TEMP" ? shortDate(ban.expires_at) : ban.mode === "PERM" ? "Permanent" : "Silent", "ops-mono");
      tableCell(tr, shortDate(ban.created_at), "ops-mono");
      const actions = el("td", "ops-actions-cell");
      if (Number(ban.active) === 1) actions.append(textButton("Lift ban", () => void liftBan(ban.id)));
      else actions.append(el("span", "ops-subtle", "lifted"));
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
    const td = el("td", "ops-empty", "No abuse flags recorded.");
    td.colSpan = 6;
    tr.append(td);
    flagsBody.append(tr);
  } else {
    suiteState.flags.forEach((flag) => {
      const tr = el("tr");
      tableCell(tr, flag.kind, "ops-mono");
      tableCell(tr, flag.user_id || "—", "ops-mono");
      tableCell(tr, flag.detail);
      tableCell(tr, String(flag.risk_score || 0), "num");
      tableCell(tr, shortDate(flag.created_at), "ops-mono");
      const actions = el("td", "ops-actions-cell");
      if (Number(flag.resolved) === 1) actions.append(el("span", "ops-subtle", "resolved"));
      else actions.append(textButton("Resolve", () => void resolveFlag(flag.id)));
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
    const td = el("td", "ops-empty", "No audit entries yet.");
    td.colSpan = 4;
    tr.append(td);
    body.append(tr);
    return;
  }
  suiteState.audit.forEach((log) => {
    const tr = el("tr");
    tableCell(tr, shortDate(log.created_at), "ops-mono");
    tableCell(tr, log.action, "ops-mono");
    tableCell(tr, log.target || "—", "ops-mono");
    tableCell(tr, log.detail || "—");
    body.append(tr);
  });
}

function updateKillSwitches() {
  const config = suiteState.config;
  if (!config) return;
  const pause = byId("ks-pause-ingestion");
  const support = byId("ks-pause-support");
  const strict = byId("ks-strict-shadow");
  const ads = byId("ks-ads-enabled");
  const threshold = byId("ks-ad-threshold");
  if (pause) pause.checked = Boolean(config.pauseIngestion);
  if (support) support.checked = Boolean(config.pauseSupport);
  if (strict) strict.checked = Boolean(config.strictAutoShadowban);
  if (ads) ads.checked = Boolean(config.adsEnabled);
  if (threshold) threshold.value = String(config.adActivationUserThreshold || 10000);
  const statePill = byId("killswitch-state");
  if (statePill) statePill.textContent = config.pauseIngestion ? "Ingestion locked" : "Live";
}

async function loadSuite() {
  try {
    const [config, members, bans, flags, audit] = await Promise.all([
      api("/api/admin/config"),
      api(`/api/admin/members?${memberQueryString()}`),
      api("/api/admin/bans"),
      api("/api/admin/abuse/flags"),
      api("/api/admin/audit?limit=200"),
    ]);
    if ([config, members, bans, flags, audit].some((result) => result.response?.status === 401)) {
      showLogin("Session expired. Authenticate again.");
      return;
    }
    if (config.response?.ok && config.payload?.success) {
      suiteState.config = config.payload.config;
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
    renderMembers();
    renderAbuse();
    renderAudit();
  } catch (err) {
    console.error("loadSuite failed:", err);
  }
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
  if (status) status.textContent = `Ban applied (${mode}).`;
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

// Global safety net: never allow unhandled errors to blank the screen
window.addEventListener("error", (event) => {
  console.error("Unhandled client error in Mission Control:", event.error || event.message);
});
window.addEventListener("unhandledrejection", (event) => {
  console.error("Unhandled rejection in Mission Control:", event.reason);
});

init();
