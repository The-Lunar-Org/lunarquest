const formatter = new Intl.NumberFormat("en-US");

const elements = {
  loginView: document.getElementById("login-view"),
  adminView: document.getElementById("admin-view"),
  headerState: document.getElementById("header-state"),
  loginForm: document.getElementById("login-form"),
  password: document.getElementById("password"),
  loginBtn: document.getElementById("login-btn"),
  loginStatus: document.getElementById("login-status"),
  refreshBtn: document.getElementById("refresh-btn"),
  logoutBtn: document.getElementById("logout-btn"),
  stateNote: document.getElementById("state-note"),
  stateButtons: [...document.querySelectorAll("[data-state]")],
  users: document.getElementById("stat-users"),
  orbs: document.getElementById("stat-orbs"),
  quests: document.getElementById("stat-quests"),
  hours: document.getElementById("stat-hours"),
  recordsBody: document.getElementById("records-body"),
  tableWrap: document.getElementById("table-wrap"),
  emptyState: document.getElementById("empty-state"),
  recordCount: document.getElementById("record-count"),
  lastUpdated: document.getElementById("last-updated"),
  search: document.getElementById("record-search"),
};

const state = {
  users: [],
  status: "in_build",
  query: "",
  loading: false,
};

function setHeaderState(label) {
  elements.headerState.textContent = label;
}

function showLogin() {
  elements.adminView.hidden = true;
  elements.loginView.hidden = false;
  setHeaderState("RESTRICTED");
  elements.password.value = "";
  elements.loginStatus.textContent = "";
  elements.password.focus();
}

function showAdmin() {
  elements.loginView.hidden = true;
  elements.adminView.hidden = false;
  setHeaderState("AUTHENTICATED");
}

function renderStatus() {
  const isLive = state.status === "live";
  elements.stateButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.state === state.status);
    button.setAttribute("aria-pressed", String(button.dataset.state === state.status));
  });
  elements.stateNote.textContent = isLive
    ? "Public leaderboard is live."
    : "Public totals are available. Standings can remain in build.";
}

function renderMetrics(stats) {
  elements.users.textContent = formatter.format(Number(stats.totalUsers) || 0);
  elements.orbs.textContent = formatter.format(Number(stats.totalOrbs) || 0);
  elements.quests.textContent = formatter.format(Number(stats.totalQuests) || 0);
  elements.hours.textContent = `${Number(stats.totalHours) || 0}h`;
}

function renderRecords() {
  const query = state.query.toLowerCase();
  const rows = state.users.filter(
    (user) =>
      !query ||
      String(user.display_name).toLowerCase().includes(query) ||
      String(user.favorite_game).toLowerCase().includes(query)
  );

  elements.recordsBody.replaceChildren();
  elements.tableWrap.hidden = rows.length === 0;
  elements.emptyState.hidden = rows.length > 0;
  elements.recordCount.textContent = `${rows.length} record${rows.length === 1 ? "" : "s"}`;

  for (const user of rows) {
    const row = document.createElement("tr");

    const runner = document.createElement("td");
    const name = document.createElement("div");
    name.className = "runner-name";
    name.textContent = user.display_name || "Verified runner";
    const game = document.createElement("div");
    game.className = "runner-game";
    game.textContent = user.favorite_game || "General quests";
    runner.append(name, game);

    const platform = document.createElement("td");
    platform.textContent = user.platform || "Desktop";

    const quests = document.createElement("td");
    quests.textContent = formatter.format(Number(user.total_quests) || 0);

    const time = document.createElement("td");
    const minutes = Number(user.total_minutes) || 0;
    time.textContent = `${Math.floor(minutes / 60)}h ${minutes % 60}m`;

    const orbs = document.createElement("td");
    orbs.textContent = formatter.format(Number(user.total_orbs) || 0);

    const active = document.createElement("td");
    active.textContent = user.last_active_at ? new Date(user.last_active_at).toLocaleString() : "Unknown";

    const actions = document.createElement("td");
    const erase = document.createElement("button");
    erase.type = "button";
    erase.className = "erase-btn";
    erase.textContent = "Erase";
    erase.addEventListener("click", () => eraseRecord(user));
    actions.append(erase);

    row.append(runner, platform, quests, time, orbs, active, actions);
    elements.recordsBody.append(row);
  }
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: "same-origin",
    cache: "no-store",
    ...options,
    headers: {
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    },
  });
  const payload = await response.json().catch(() => ({}));
  return { response, payload };
}

async function loadData() {
  if (state.loading) return;
  state.loading = true;
  try {
    const { response, payload } = await api("/api/admin/data");
    if (response.status === 401) {
      showLogin();
      return;
    }
    if (!response.ok || !payload.success) throw new Error(payload.error || "Unable to load admin data.");

    state.status = payload.leaderboardStatus === "live" ? "live" : "in_build";
    state.users = Array.isArray(payload.users) ? payload.users : [];
    renderStatus();
    renderMetrics(payload.stats || {});
    renderRecords();
    elements.lastUpdated.textContent = `Synced ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  } catch (error) {
    elements.stateNote.textContent = error.message;
  } finally {
    state.loading = false;
  }
}

async function eraseRecord(user) {
  if (!window.confirm(`Erase all records for ${user.display_name}?`)) return;
  const { response, payload } = await api("/api/admin/erase", {
    method: "POST",
    body: JSON.stringify({ userId: user.id }),
  });
  if (!response.ok || !payload.success) {
    elements.stateNote.textContent = payload.error || "Erase failed.";
    return;
  }
  await loadData();
}

elements.loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const password = elements.password.value;
  if (!password) return;

  elements.loginBtn.disabled = true;
  elements.loginBtn.textContent = "Verifying";
  elements.loginStatus.textContent = "Checking credentials / rate-limited";

  try {
    const { response, payload } = await api("/api/admin/login", {
      method: "POST",
      body: JSON.stringify({ password }),
    });

    if (!response.ok || !payload.success) {
      throw new Error(response.status === 429 ? "Too many attempts. Try again later." : "Invalid credentials.");
    }

    showAdmin();
    await loadData();
  } catch (error) {
    elements.loginStatus.textContent = error.message;
    elements.password.value = "";
    elements.password.focus();
  } finally {
    elements.loginBtn.disabled = false;
    elements.loginBtn.textContent = "Authenticate";
  }
});

elements.logoutBtn.addEventListener("click", async () => {
  await api("/api/admin/logout", { method: "POST" });
  state.users = [];
  showLogin();
});

elements.refreshBtn.addEventListener("click", loadData);

elements.stateButtons.forEach((button) => {
  button.addEventListener("click", async () => {
    if (button.dataset.state === state.status) return;
    elements.stateNote.textContent = "Updating edge state";
    const { response, payload } = await api("/api/admin/status", {
      method: "POST",
      body: JSON.stringify({ status: button.dataset.state }),
    });
    if (!response.ok || !payload.success) {
      elements.stateNote.textContent = payload.error || "State update failed.";
      return;
    }
    state.status = payload.leaderboardStatus;
    renderStatus();
  });
});

elements.search.addEventListener("input", (event) => {
  state.query = event.target.value.trim();
  renderRecords();
});

async function init() {
  const { response } = await api("/api/admin/session");
  if (response.ok) {
    showAdmin();
    await loadData();
  } else {
    showLogin();
  }
}

init();
