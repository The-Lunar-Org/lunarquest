/**
 * LunarQuest Mission Control — Production Operations Engine
 * Zero-trust Swiss monochrome dashboard.
 * Safe DOM rendering only: strictly ZERO .innerHTML, insertAdjacentHTML, or eval.
 */

(function () {
  "use strict";

  /* ---------------- State Management ---------------- */
  const state = {
    authenticated: false,
    currentSection: "overview",
    lastSyncedAt: null,
    latencyMs: null,
    lastError: null,
    retryingAction: null,
    overview: null,
    members: [],
    membersFilter: { status: "all", os: "all", q: "", sort: "quests" },
    selectedMembers: new Set(),
    activeMemberDetail: null,
    riskQueue: [],
    bans: [],
    filters: [],
    moderation: [],
    moderationFilter: { status: "all", q: "" },
    support: [],
    supportFilter: { status: "open", q: "" },
    selectedSupport: new Set(),
    activeSupportDetail: null,
    catalog: [],
    catalogFilter: "all",
    release: null,
    auditLogs: [],
    auditFilter: "",
    flags: {},
    confirmCallback: null,
  };

  /* ---------------- Safe DOM Helpers ---------------- */
  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value === null || value === undefined) continue;
      if (key === "className" || key === "class") {
        node.className = String(value);
      } else if (key === "textContent" || key === "text") {
        node.textContent = String(value);
      } else if (key === "disabled" || key === "checked" || key === "required" || key === "hidden") {
        node[key] = Boolean(value);
      } else if (key.startsWith("data-") || key.startsWith("aria-") || key === "role") {
        node.setAttribute(key, String(value));
      } else if (key === "on") {
        for (const [evt, fn] of Object.entries(value)) {
          node.addEventListener(evt, fn);
        }
      } else {
        node.setAttribute(key, String(value));
      }
    }
    const childList = Array.isArray(children) ? children : [children];
    for (const child of childList) {
      if (!child) continue;
      if (typeof child === "string" || typeof child === "number") {
        node.appendChild(document.createTextNode(String(child)));
      } else if (child instanceof Node) {
        node.appendChild(child);
      }
    }
    return node;
  }

  function clearElement(node) {
    while (node && node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function svgIcon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttributeNS("http://www.w3.org/1999/xlink", "href", "#" + name);
    use.setAttribute("href", "#" + name);
    svg.appendChild(use);
    return svg;
  }

  function getCookie(name) {
    const cookieHeader = document.cookie || "";
    for (const part of cookieHeader.split(";")) {
      const [key, ...value] = part.trim().split("=");
      if (key === name) return decodeURIComponent(value.join("="));
    }
    return "";
  }

  function getCsrfToken() {
    return getCookie("__Host-lq_admin_csrf") || getCookie("lq_admin_csrf") || "";
  }

  function formatDate(iso) {
    if (!iso) return "—";
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return String(iso);
      return d.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
    } catch {
      return String(iso);
    }
  }

  function truncate(str, len = 16) {
    if (!str) return "—";
    const s = String(str);
    return s.length > len ? s.slice(0, len) + "…" : s;
  }

  /* ---------------- API Client ---------------- */
  async function api(path, options = {}) {
    const started = performance.now();
    const url = `/api/${path.replace(/^\//, "")}`;
    const headers = {
      Accept: "application/json",
      ...(options.headers || {}),
    };

    const isMutating = options.method && options.method !== "GET" && options.method !== "HEAD";
    if (isMutating) {
      const csrf = getCsrfToken();
      if (csrf) headers["X-Admin-CSRF"] = csrf;
      if (options.body && typeof options.body === "object" && !(options.body instanceof FormData)) {
        headers["Content-Type"] = "application/json";
        options.body = JSON.stringify(options.body);
      }
    }

    try {
      updateSyncStatus("Syncing...");
      const response = await fetch(url, {
        ...options,
        headers,
        credentials: "same-origin",
      });

      const latency = Math.round(performance.now() - started);
      state.latencyMs = latency;

      if (response.status === 401) {
        showLogin();
        updateSyncStatus("Unauthorized", "danger");
        throw new Error("Admin session expired or unauthenticated.");
      }

      const data = await response.json().catch(() => ({ success: false, error: "Invalid JSON response." }));

      if (!response.ok || !data.success) {
        const errorMsg = data.error || `HTTP ${response.status} ${response.statusText}`;
        showDiagnostic({
          endpoint: url,
          statusCode: response.status,
          statusText: response.statusText || "Request Failed",
          reason: errorMsg,
          retryFn: () => api(path, options),
        });
        updateSyncStatus(`Degraded · HTTP ${response.status}`, "danger");
        const err = new Error(errorMsg);
        err.status = response.status;
        err.data = data;
        throw err;
      }

      hideDiagnostic();
      updateSyncStatus(`Synced · ${latency}ms`, "online");
      return data;
    } catch (err) {
      if (err.status !== 401) {
        showDiagnostic({
          endpoint: url,
          statusCode: err.status || 0,
          statusText: err.status ? `HTTP ${err.status}` : "Network Error",
          reason: err.message || "Failed to reach edge endpoint.",
          retryFn: () => api(path, options),
        });
        updateSyncStatus("Degraded · Edge Unreachable", "danger");
      }
      throw err;
    }
  }

  function updateSyncStatus(text, dotClass = "online") {
    const headerStatus = document.getElementById("header-status-text");
    const headerDot = document.querySelector("#header-state .status-dot");
    const railLatency = document.getElementById("rail-latency");
    const railStatus = document.getElementById("rail-status");
    const railDot = document.getElementById("rail-dot");
    const footerSync = document.getElementById("footer-sync");

    if (headerStatus) headerStatus.textContent = text.toUpperCase();
    if (headerDot) {
      headerDot.className = "status-dot " + (dotClass === "online" ? "status-dot--online" : "status-dot--danger");
    }
    if (state.latencyMs !== null && railLatency) {
      railLatency.textContent = `${state.latencyMs} ms`;
    }
    if (railStatus) {
      railStatus.textContent = text;
    }
    if (railDot) {
      railDot.className = "status-dot " + (dotClass === "online" ? "status-dot--online" : "status-dot--danger");
    }
    if (footerSync) {
      footerSync.textContent = new Date().toLocaleTimeString("en-GB", { hour12: false });
    }
  }

  function showDiagnostic({ endpoint, statusCode, statusText, reason, retryFn }) {
    const diag = document.getElementById("ops-diagnostic");
    if (!diag) return;
    const codeEl = document.getElementById("diag-status-code");
    const endEl = document.getElementById("diag-endpoint");
    const statEl = document.getElementById("diag-status-text");
    const reasonEl = document.getElementById("diag-reason");
    const retryBtn = document.getElementById("diag-retry-btn");

    if (codeEl) codeEl.textContent = statusCode ? `HTTP ${statusCode}` : "ERROR";
    if (endEl) endEl.textContent = endpoint;
    if (statEl) statEl.textContent = statusText;
    if (reasonEl) reasonEl.textContent = reason;

    state.activeRetryFn = retryFn;
    diag.hidden = false;
  }

  function hideDiagnostic() {
    const diag = document.getElementById("ops-diagnostic");
    if (diag) diag.hidden = true;
  }

  /* ---------------- Navigation & View Switching ---------------- */
  const SECTIONS = {
    overview: { kicker: "Mission Telemetry", title: "Overview", desc: "Real-time edge telemetry, platform health, and operational kill-switches." },
    members: { kicker: "Registry Ledger", title: "Members & Telemetry", desc: "Searchable, sortable member directory backed by indexed ledger queries." },
    abuse: { kicker: "Integrity Enforcement", title: "Abuse, Bans & Anti-Bot Queue", desc: "High-risk anti-bot queues, hardware blacklist challenges, and content filters." },
    moderation: { kicker: "Public Standings", title: "Leaderboard Moderation", desc: "Audit anomalous totals, exclude profiles from public standings, or erase fraudulent data." },
    support: { kicker: "User Inquiries", title: "Support & Triage", desc: "Bug reports and missing-game requests submitted by the desktop app." },
    catalog: { kicker: "Detection Engine", title: "Detectable Catalog", desc: "Tracked campaigns eligible for automated quest detection and orb rewards." },
    release: { kicker: "Deployment Gates", title: "Release & Security Config", desc: "Update operational version surfaces and Ed25519 signature enforcement gates." },
    audit: { kicker: "Immutable Trail", title: "Immutable Audit Log", desc: "Append-only record of logins, lockouts, bans, score resets, and config updates." },
  };

  function switchSection(sectionId) {
    if (!SECTIONS[sectionId]) return;
    state.currentSection = sectionId;

    document.querySelectorAll(".ops-nav-item").forEach((btn) => {
      if (btn.getAttribute("data-section") === sectionId) {
        btn.setAttribute("aria-current", "page");
      } else {
        btn.removeAttribute("aria-current");
      }
    });

    const meta = SECTIONS[sectionId];
    const kickerEl = document.getElementById("section-kicker");
    const titleEl = document.getElementById("section-title");
    const descEl = document.getElementById("section-desc");
    if (kickerEl) kickerEl.textContent = meta.kicker;
    if (titleEl) titleEl.textContent = meta.title;
    if (descEl) descEl.textContent = meta.desc;

    document.querySelectorAll(".ops-panel").forEach((panel) => {
      panel.hidden = panel.getAttribute("data-panel") !== sectionId;
    });

    loadSectionData(sectionId);
  }

  async function loadSectionData(sectionId) {
    switch (sectionId) {
      case "overview":
        return loadOverview();
      case "members":
        return loadMembers();
      case "abuse":
        return Promise.all([loadRiskQueue(), loadBans(), loadFilters()]);
      case "moderation":
        return loadModeration();
      case "support":
        return loadSupport();
      case "catalog":
        return loadCatalog();
      case "release":
        return loadRelease();
      case "audit":
        return loadAudit();
    }
  }

  /* ---------------- Module 1: Overview ---------------- */
  async function loadOverview() {
    try {
      const data = await api("admin/overview");
      state.overview = data;

      const totals = data.stats || data.totals || {};
      const active24El = document.getElementById("stat-active-24h");
      const comp24El = document.getElementById("stat-completions-24h");
      const guarEl = document.getElementById("stat-quarantined");
      const bansEl = document.getElementById("stat-active-bans");
      const ticketsEl = document.getElementById("stat-open-tickets");

      if (active24El) active24El.textContent = Number(totals.activeDevices24h || 0).toLocaleString();
      if (comp24El) comp24El.textContent = Number(totals.completions24h || 0).toLocaleString();
      if (guarEl) guarEl.textContent = Number(totals.highRiskQuarantined || 0).toLocaleString();
      if (bansEl) bansEl.textContent = Number(totals.activeBans || 0).toLocaleString();
      if (ticketsEl) ticketsEl.textContent = Number(totals.openSupportTickets || 0).toLocaleString();

      // OS Breakdown
      const osContainer = document.getElementById("os-breakdown-list");
      if (osContainer) {
        clearElement(osContainer);
        const platforms = data.platforms || { macos: 0, windows: 0, linux: 0, other: 0 };
        const totalOS = Math.max(1, (platforms.macos || 0) + (platforms.windows || 0) + (platforms.linux || 0) + (platforms.other || 0));
        const platformItems = [
          { name: "macOS", count: platforms.macos || 0 },
          { name: "Windows", count: platforms.windows || 0 },
          { name: "Linux", count: platforms.linux || 0 },
        ];
        if (platforms.other > 0) {
          platformItems.push({ name: "Other / Web", count: platforms.other });
        }
        for (const item of platformItems) {
          const pct = Math.round((item.count / totalOS) * 100);
          osContainer.appendChild(
            el("div", { className: "ops-breakdown-item" }, [
              el("div", { className: "ops-breakdown-label" }, [
                el("span", { textContent: item.name }),
                el("strong", { className: "ops-mono", textContent: `${item.count} (${pct}%)` }),
              ]),
              el("div", { className: "ops-bar-track" }, [
                el("div", { className: "ops-bar-fill", style: `width: ${pct}%;` }),
              ]),
            ])
          );
        }
      }

      // Version Breakdown
      const verContainer = document.getElementById("version-breakdown-list");
      if (verContainer) {
        clearElement(verContainer);
        const versions = data.versions || [];
        if (versions.length === 0) {
          verContainer.appendChild(el("div", { className: "ops-subtle ops-mono", textContent: "No client version telemetry recorded." }));
        } else {
          const totalVer = Math.max(1, versions.reduce((sum, v) => sum + (v.count || 0), 0));
          for (const v of versions) {
            const pct = Math.round(((v.count || 0) / totalVer) * 100);
            verContainer.appendChild(
              el("div", { className: "ops-breakdown-item" }, [
                el("div", { className: "ops-breakdown-label" }, [
                  el("span", { className: "ops-mono", textContent: v.version || "unknown" }),
                  el("strong", { className: "ops-mono", textContent: `${v.count} (${pct}%)` }),
                ]),
                el("div", { className: "ops-bar-track" }, [
                  el("div", { className: "ops-bar-fill", style: `width: ${pct}%;` }),
                ]),
              ])
            );
          }
        }
      }

      // Operational Kill-Switches
      const configData = await api("admin/config");
      const flags = configData.config || {};
      state.flags = flags;

      const ksIngest = document.getElementById("ks-pause-ingestion");
      const ksSupport = document.getElementById("ks-pause-support");
      const ksShadow = document.getElementById("ks-strict-shadow");
      const ksIpc = document.getElementById("ks-ipc-override");

      if (ksIngest) ksIngest.checked = Boolean(flags.pauseIngestion);
      if (ksSupport) ksSupport.checked = Boolean(flags.pauseSupport);
      if (ksShadow) ksShadow.checked = Boolean(flags.strictAutoShadowban);
      if (ksIpc) ksIpc.checked = Boolean(flags.emergencyIpcOverride);
    } catch (err) {
      console.error("Overview error:", err);
    }
  }

  async function updateConfigFlag(key, value) {
    try {
      const res = await api("admin/config", {
        method: "POST",
        body: { [key]: value },
      });
      state.flags = res.config || {};
    } catch (err) {
      console.error("Failed to update flag:", err);
      loadOverview();
    }
  }

  /* ---------------- Module 2: Members & Telemetry ---------------- */
  async function loadMembers() {
    try {
      const params = new URLSearchParams();
      if (state.membersFilter.status !== "all") params.set("status", state.membersFilter.status);
      if (state.membersFilter.os !== "all") params.set("os", state.membersFilter.os);
      if (state.membersFilter.q) params.set("q", state.membersFilter.q);
      if (state.membersFilter.sort) params.set("sort", state.membersFilter.sort);

      const data = await api(`admin/members?${params.toString()}`);
      state.members = data.members || [];
      renderMembersTable();
    } catch (err) {
      console.error("Members error:", err);
    }
  }

  function renderMembersTable() {
    const tbody = document.getElementById("members-body");
    const countEl = document.getElementById("members-count");
    if (!tbody) return;
    clearElement(tbody);

    if (countEl) countEl.textContent = `${state.members.length} members`;

    if (state.members.length === 0) {
      const tr = el("tr", {}, [
        el("td", { colSpan: 10, style: "text-align: center; padding: 32px; color: var(--muted);" }, "No members match the query."),
      ]);
      tbody.appendChild(tr);
      return;
    }

    for (const m of state.members) {
      const isSelected = state.selectedMembers.has(m.id);
      const tr = el("tr", { "data-user-id": m.id, className: isSelected ? "is-selected" : "" });

      // Checkbox
      const checkTd = el("td", { className: "check" }, [
        el("input", {
          type: "checkbox",
          className: "ops-check member-checkbox",
          checked: isSelected,
          on: {
            change: (e) => {
              if (e.target.checked) {
                state.selectedMembers.add(m.id);
                tr.classList.add("is-selected");
              } else {
                state.selectedMembers.delete(m.id);
                tr.classList.remove("is-selected");
              }
              updateBulkBanButton();
              updateMemberSelectAllCheckbox();
            },
          },
        }),
      ]);

      // Status Badge
      let badgeClass = "ops-status-badge--active";
      let badgeText = "Active";
      if (m.banMode) {
        badgeClass = "ops-status-badge--banned";
        badgeText = m.banMode;
      } else if (m.moderationStatus === "quarantined" || m.flagged) {
        badgeClass = "ops-status-badge--quarantined";
        badgeText = "Quarantined";
      }
      const statusTd = el("td", {}, [
        el("span", { className: `ops-status-badge ${badgeClass}`, textContent: badgeText }),
      ]);

      // Runner Name & Truncated ID
      const runnerTd = el("td", {}, [
        el("div", { className: "ops-table-runner" }, [
          el("span", { className: "ops-table-runner-handle", textContent: m.displayName || m.handle || "Runner" }),
          el("span", { className: "ops-table-runner-id", textContent: truncate(m.id, 16) }),
        ]),
      ]);

      // OS / Client Version
      const osTd = el("td", {}, [
        el("div", { className: "ops-mono", style: "font-size: 11px;" }, [
          el("div", { textContent: m.platform || "unknown" }),
          el("div", { style: "color: var(--label);", textContent: m.clientVersion || "—" }),
        ]),
      ]);

      // Ed25519 Signing status
      const signTd = el("td", {}, [
        m.hasEd25519
          ? el("span", { className: "ops-status-badge ops-status-badge--active", textContent: "Signed" })
          : el("span", { className: "ops-status-badge ops-status-badge--muted", textContent: "Unsigned" }),
      ]);

      // Quests, Orbs, Risk
      const questsTd = el("td", { className: "num", textContent: Number(m.totalQuests || 0).toLocaleString() });
      const orbsTd = el("td", { className: "num", textContent: Number(m.totalOrbs || 0).toLocaleString() });
      const riskTd = el("td", { className: "num", textContent: String(m.riskScore || 0) });

      // Last Active
      const lastActiveTd = el("td", { className: "ops-mono", style: "font-size: 11px;", textContent: formatDate(m.lastActiveAt) });

      // Actions
      const inspectBtn = el("button", {
        type: "button",
        className: "ops-btn ops-btn--secondary",
        style: "padding: 3px 8px; font-size: 11px;",
        textContent: "Inspect",
        on: {
          click: () => openMemberDrawer(m.id),
        },
      });

      const actionsTd = el("td", { className: "ops-td-actions" }, [inspectBtn]);

      tr.appendChild(checkTd);
      tr.appendChild(statusTd);
      tr.appendChild(runnerTd);
      tr.appendChild(osTd);
      tr.appendChild(signTd);
      tr.appendChild(questsTd);
      tr.appendChild(orbsTd);
      tr.appendChild(riskTd);
      tr.appendChild(lastActiveTd);
      tr.appendChild(actionsTd);

      tbody.appendChild(tr);
    }
    updateMemberSelectAllCheckbox();
    updateBulkBanButton();
  }

  function updateMemberSelectAllCheckbox() {
    const selectAll = document.getElementById("member-select-all");
    if (!selectAll) return;
    const list = state.members || [];
    if (list.length === 0) {
      selectAll.checked = false;
      selectAll.indeterminate = false;
      return;
    }
    let selectedCount = 0;
    for (const m of list) {
      if (state.selectedMembers.has(m.id)) selectedCount++;
    }
    if (selectedCount === 0) {
      selectAll.checked = false;
      selectAll.indeterminate = false;
    } else if (selectedCount === list.length) {
      selectAll.checked = true;
      selectAll.indeterminate = false;
    } else {
      selectAll.checked = false;
      selectAll.indeterminate = true;
    }
  }

  function updateBulkBanButton() {
    const btn = document.getElementById("members-bulk-ban");
    if (btn) {
      btn.disabled = state.selectedMembers.size === 0;
      btn.textContent = state.selectedMembers.size > 0 ? `Bulk Ban & Wipe Scores (${state.selectedMembers.size})` : "Bulk Ban & Wipe Scores";
    }
  }

  async function openMemberDrawer(memberId) {
    const drawer = document.getElementById("member-dialog");
    const detailEl = document.getElementById("member-detail");
    if (!drawer || !detailEl) return;
    clearElement(detailEl);

    try {
      const data = await api(`admin/members/detail?userId=${encodeURIComponent(memberId)}`);
      state.activeMemberDetail = data;
      const m = data.member || {};
      const t = data.telemetry || {};

      detailEl.appendChild(el("div", { className: "ops-detail-row" }, [
        el("span", { textContent: "Runner Handle" }),
        el("strong", { textContent: m.displayName || m.handle || "Runner" }),
      ]));
      detailEl.appendChild(el("div", { className: "ops-detail-row" }, [
        el("span", { textContent: "User ID" }),
        el("code", { className: "ops-mono", textContent: m.id }),
      ]));
      detailEl.appendChild(el("div", { className: "ops-detail-row" }, [
        el("span", { textContent: "Device Hash" }),
        el("code", { className: "ops-mono", textContent: m.deviceHash || "—" }),
      ]));
      detailEl.appendChild(el("div", { className: "ops-detail-row" }, [
        el("span", { textContent: "Salted /24 Subnet Hash (Cluster Size)" }),
        el("strong", { className: "ops-mono", textContent: `${t.subnetHash ? t.subnetHash.slice(0, 16) + "…" : "—"} (${data.clusterSize || 1} devices in cluster)` }),
      ]));
      detailEl.appendChild(el("div", { className: "ops-detail-row" }, [
        el("span", { textContent: "Ed25519 Signing Public Key" }),
        el("code", { className: "ops-mono", textContent: data.deviceKey ? truncate(data.deviceKey.pubkey, 32) : "Unregistered" }),
      ]));
      detailEl.appendChild(el("div", { className: "ops-detail-row" }, [
        el("span", { textContent: "Risk Score / Moderation Status" }),
        el("strong", { className: "ops-mono", textContent: `Risk: ${t.riskScore} · Status: ${m.moderationStatus || "clear"}` }),
      ]));
      detailEl.appendChild(el("div", { className: "ops-detail-row" }, [
        el("span", { textContent: "Total Quests / Orbs Earned" }),
        el("strong", { className: "ops-mono", textContent: `${Number(m.totalQuests || 0).toLocaleString()} Quests · ${Number(m.totalOrbs || 0).toLocaleString()} Orbs` }),
      ]));
      const linked = Array.isArray(data.linkedProviders) && data.linkedProviders.length > 0
        ? data.linkedProviders
        : [];
      detailEl.appendChild(el("div", { className: "ops-detail-row" }, [
        el("span", { textContent: "Linked Identity Badges" }),
        el("div", { style: "display: flex; gap: 6px; flex-wrap: wrap;" },
          linked.length > 0
            ? linked.map((p) => el("span", { className: "ops-status-badge ops-status-badge--success", textContent: p }))
            : [el("span", { className: "ops-status-badge ops-status-badge--muted", textContent: "None" })]
        ),
      ]));

      // Wire drawer actions
      state.activeMember = m;
      drawer.showModal();
    } catch (err) {
      console.error("Member detail error:", err);
    }
  }

  /* ---------------- Module 3: Abuse, Bans & Anti-Bot Queue ---------------- */
  async function loadRiskQueue() {
    try {
      const data = await api("admin/risk-queue");
      state.riskQueue = data.queue || [];
      renderRiskTable();
    } catch (err) {
      console.error("Risk queue error:", err);
    }
  }

  function renderRiskTable() {
    const tbody = document.getElementById("risk-body");
    if (!tbody) return;
    clearElement(tbody);

    if (state.riskQueue.length === 0) {
      tbody.appendChild(el("tr", {}, [
        el("td", { colSpan: 6, style: "text-align: center; padding: 24px; color: var(--muted);" }, "Anti-bot queue is clear. No high-risk accounts detected."),
      ]));
      return;
    }

    for (const r of state.riskQueue) {
      const tr = el("tr", {}, [
        el("td", {}, [
          el("div", { className: "ops-table-runner" }, [
            el("span", { className: "ops-table-runner-handle", textContent: r.displayName || r.handle || "Runner" }),
            el("span", { className: "ops-table-runner-id", textContent: truncate(r.id, 16) }),
          ]),
        ]),
        el("td", { className: "num", textContent: String(r.riskScore) }),
        el("td", { className: "ops-mono", style: "font-size: 11px;", textContent: r.evidence.join(", ") || "Risk flag" }),
        el("td", { className: "num", textContent: String(r.clusterDevices || 1) }),
        el("td", {}, [
          el("span", { className: "ops-status-badge ops-status-badge--quarantined", textContent: r.moderationStatus }),
        ]),
        el("td", { className: "ops-td-actions" }, [
          el("button", {
            type: "button",
            className: "ops-btn ops-btn--secondary",
            style: "padding: 3px 8px; font-size: 11px;",
            textContent: "Shadow",
            on: {
              click: () => confirmSecurityAction("Shadow ban this runner?", async () => {
                await api("admin/risk/action", { method: "POST", body: { memberId: r.id, action: "shadow", reason: "High-risk queue sanction" } });
                loadRiskQueue();
              }),
            },
          }),
          r.clusterDevices > 1
            ? el("button", {
                type: "button",
                className: "ops-btn ops-btn--danger-ghost",
                style: "padding: 3px 8px; font-size: 11px;",
                textContent: `Cluster Sweep (${r.clusterDevices})`,
                on: {
                  click: () => confirmSecurityAction(`Shadow ban all ${r.clusterDevices} devices sharing subnet ${truncate(r.subnetHash, 12)}?`, async () => {
                    await api("admin/risk/action", { method: "POST", body: { memberId: r.id, subnetHash: r.subnetHash, action: "cluster", reason: "Subnet cluster sweep" } });
                    loadRiskQueue();
                  }),
                },
              })
            : null,
          el("button", {
            type: "button",
            className: "ops-btn ops-btn--secondary",
            style: "padding: 3px 8px; font-size: 11px;",
            textContent: "Clawback",
            on: {
              click: () => confirmSecurityAction("Clawback and zero all scores for this runner?", async () => {
                await api("admin/risk/action", { method: "POST", body: { memberId: r.id, action: "clawback", reason: "Risk score clawback" } });
                loadRiskQueue();
              }),
            },
          }),
        ]),
      ]);
      tbody.appendChild(tr);
    }
  }

  async function loadBans() {
    try {
      const data = await api("admin/bans");
      state.bans = data.bans || [];
      renderBansTable();
    } catch (err) {
      console.error("Bans error:", err);
    }
  }

  function renderBansTable() {
    const tbody = document.getElementById("bans-body");
    const countEl = document.getElementById("bans-count");
    if (!tbody) return;
    clearElement(tbody);

    if (countEl) countEl.textContent = `${state.bans.length} bans`;

    if (state.bans.length === 0) {
      tbody.appendChild(el("tr", {}, [
        el("td", { colSpan: 5, style: "text-align: center; padding: 20px; color: var(--muted);" }, "No active sanctions in ledger."),
      ]));
      return;
    }

    for (const b of state.bans) {
      const tr = el("tr", {}, [
        el("td", {}, [
          el("span", {
            className: `ops-status-badge ${b.mode === "PERM" || b.mode === "HWID_PENDING" ? "ops-status-badge--banned" : "ops-status-badge--quarantined"}`,
            textContent: b.mode,
          }),
        ]),
        el("td", { className: "ops-mono", style: "font-size: 11px;", textContent: truncate(b.member_id || b.device_hash || b.network_hash, 18) }),
        el("td", { textContent: b.reason || "—" }),
        el("td", { className: "ops-mono", style: "font-size: 11px;", textContent: formatDate(b.expires_at) }),
        el("td", { className: "ops-td-actions" }, [
          el("button", {
            type: "button",
            className: "ops-btn ops-btn--secondary",
            style: "padding: 3px 8px; font-size: 11px;",
            textContent: "Lift Ban",
            on: {
              click: () => confirmSecurityAction("Lift this ban sanction?", async () => {
                await api("admin/bans/lift", { method: "POST", body: { id: b.id } });
                loadBans();
              }),
            },
          }),
        ]),
      ]);
      tbody.appendChild(tr);
    }
  }

  async function loadFilters() {
    try {
      const data = await api("admin/filters");
      state.filters = data.filters || [];
      renderFiltersTable();
    } catch (err) {
      console.error("Filters error:", err);
    }
  }

  function renderFiltersTable() {
    const tbody = document.getElementById("filters-body");
    if (!tbody) return;
    clearElement(tbody);

    if (state.filters.length === 0) {
      tbody.appendChild(el("tr", {}, [
        el("td", { colSpan: 3, style: "text-align: center; padding: 14px; color: var(--muted);" }, "No custom content filters configured."),
      ]));
      return;
    }

    for (const f of state.filters) {
      const tr = el("tr", {}, [
        el("td", { className: "ops-mono", textContent: f.pattern }),
        el("td", {}, [
          el("span", { className: "ops-status-badge ops-status-badge--muted", textContent: f.kind }),
        ]),
        el("td", { className: "ops-td-actions" }, [
          el("button", {
            type: "button",
            className: "ops-btn ops-btn--danger-ghost",
            style: "padding: 2px 6px; font-size: 10px;",
            textContent: "Delete",
            on: {
              click: async () => {
                await api("admin/filters/delete", { method: "POST", body: { id: f.id } });
                loadFilters();
              },
            },
          }),
        ]),
      ]);
      tbody.appendChild(tr);
    }
  }

  /* ---------------- Module 4: Leaderboard Moderation ---------------- */
  async function loadModeration() {
    try {
      const params = new URLSearchParams();
      if (state.moderationFilter.status !== "all") params.set("status", state.moderationFilter.status);
      if (state.moderationFilter.q) params.set("q", state.moderationFilter.q);

      const data = await api(`admin/leaderboard?${params.toString()}`);
      state.moderation = data.users || [];
      renderModerationTable();
    } catch (err) {
      console.error("Moderation error:", err);
    }
  }

  function renderModerationTable() {
    const tbody = document.getElementById("moderation-body");
    const countEl = document.getElementById("moderation-count");
    if (!tbody) return;
    clearElement(tbody);

    if (countEl) countEl.textContent = `${state.moderation.length} records`;

    if (state.moderation.length === 0) {
      tbody.appendChild(el("tr", {}, [
        el("td", { colSpan: 8, style: "text-align: center; padding: 28px; color: var(--muted);" }, "No moderation records found."),
      ]));
      return;
    }

    for (const u of state.moderation) {
      const tr = el("tr", {}, [
        el("td", {}, [
          el("div", { className: "ops-table-runner" }, [
            el("span", { className: "ops-table-runner-handle", textContent: u.displayName || u.handle || "Runner" }),
            el("span", { className: "ops-table-runner-id", textContent: truncate(u.id, 16) }),
          ]),
        ]),
        el("td", { className: "ops-mono", style: "font-size: 11px;", textContent: u.platform || "—" }),
        el("td", { className: "num", textContent: Number(u.total_quests || 0).toLocaleString() }),
        el("td", { className: "num", textContent: Number(u.total_orbs || 0).toLocaleString() }),
        el("td", { className: "num", textContent: String(u.active_days || 0) }),
        el("td", { className: "ops-mono", style: "font-size: 11px;", textContent: (u.heuristics && u.heuristics.length) ? u.heuristics.join(", ") : "Within bounds" }),
        el("td", {}, [
          el("span", {
            className: `ops-status-badge ${u.moderation_status === "banned" ? "ops-status-badge--banned" : u.moderation_status === "quarantined" ? "ops-status-badge--quarantined" : "ops-status-badge--active"}`,
            textContent: u.moderation_status || "Public",
          }),
        ]),
        el("td", { className: "ops-td-actions" }, [
          el("button", {
            type: "button",
            className: "ops-btn ops-btn--secondary",
            style: "padding: 3px 8px; font-size: 11px;",
            textContent: "Shadow Hide",
            on: {
              click: () => confirmSecurityAction("Shadow hide this profile from public standings?", async () => {
                await api("admin/leaderboard", { method: "POST", body: { userId: u.id, action: "shadow_hide", reason: "Administrative leaderboard shadow-hide" } });
                loadModeration();
              }),
            },
          }),
          el("button", {
            type: "button",
            className: "ops-btn ops-btn--danger-ghost",
            style: "padding: 3px 8px; font-size: 11px;",
            textContent: "Clawback",
            on: {
              click: () => confirmSecurityAction("Zero all scores and purge edge cache for this profile?", async () => {
                await api("admin/leaderboard", { method: "POST", body: { userId: u.id, action: "score_clawback", reason: "Score clawback" } });
                loadModeration();
              }),
            },
          }),
          el("button", {
            type: "button",
            className: "ops-btn ops-btn--danger-ghost",
            style: "padding: 3px 8px; font-size: 11px;",
            textContent: "Erase",
            on: {
              click: () => confirmSecurityAction("GDPR Full Erase: Wipe this profile across all tables?", async () => {
                await api("admin/leaderboard", { method: "POST", body: { userId: u.id, action: "erase", reason: "GDPR Erase" } });
                loadModeration();
              }),
            },
          }),
        ]),
      ]);
      tbody.appendChild(tr);
    }
  }

  /* ---------------- Module 5: Support & Triage ---------------- */
  async function loadSupport() {
    try {
      const params = new URLSearchParams();
      if (state.supportFilter.status !== "all") params.set("status", state.supportFilter.status);
      const data = await api(`admin/support?${params.toString()}`);
      state.support = data.requests || [];
      renderSupportTable();
    } catch (err) {
      console.error("Support error:", err);
    }
  }

  function renderSupportTable() {
    const tbody = document.getElementById("support-body");
    const countEl = document.getElementById("support-count");
    if (!tbody) return;
    clearElement(tbody);

    let filtered = state.support;
    if (state.supportFilter.q) {
      const q = state.supportFilter.q.toLowerCase();
      filtered = filtered.filter(
        (s) =>
          (s.ticket_id && s.ticket_id.toLowerCase().includes(q)) ||
          (s.title && s.title.toLowerCase().includes(q)) ||
          (s.request_title && s.request_title.toLowerCase().includes(q)) ||
          (s.contact && s.contact.toLowerCase().includes(q)) ||
          (s.contact_handle && s.contact_handle.toLowerCase().includes(q)) ||
          (s.application_id && s.application_id.toLowerCase().includes(q))
      );
    }

    if (countEl) countEl.textContent = `${filtered.length} tickets`;

    if (filtered.length === 0) {
      tbody.appendChild(el("tr", {}, [
        el("td", { colSpan: 7, style: "text-align: center; padding: 28px; color: var(--muted);" }, "The support queue is clear."),
      ]));
      return;
    }

    for (const s of filtered) {
      const isSelected = state.selectedSupport.has(s.id);
      const tr = el("tr", { className: isSelected ? "is-selected" : "" }, [
        el("td", { className: "check" }, [
          el("input", {
            type: "checkbox",
            className: "ops-check support-checkbox",
            checked: isSelected,
            on: {
              change: (e) => {
                if (e.target.checked) {
                  state.selectedSupport.add(s.id);
                  tr.classList.add("is-selected");
                } else {
                  state.selectedSupport.delete(s.id);
                  tr.classList.remove("is-selected");
                }
                updateSupportBulkButtons();
                updateSupportSelectAllCheckbox(filtered);
              },
            },
          }),
        ]),
        el("td", { className: "ops-mono", style: "font-size: 11px;", textContent: s.ticket_id || s.id }),
        el("td", {}, [
          el("span", { className: "ops-status-badge ops-status-badge--muted", textContent: s.type || s.kind || "support" }),
        ]),
        el("td", {}, [
          el("div", { style: "font-weight: 600; color: var(--text);", textContent: s.title || s.request_title || s.subject || "No Subject" }),
          el("div", { className: "ops-subtle", style: "font-size: 11px;", textContent: s.contact || s.contact_handle || "Anonymous" }),
        ]),
        el("td", { className: "ops-mono", style: "font-size: 11px;", textContent: s.platform || "—" }),
        el("td", {}, [
          el("span", {
            className: `ops-status-badge ${s.status === "open" ? "ops-status-badge--active" : "ops-status-badge--muted"}`,
            textContent: s.status,
          }),
        ]),
        el("td", { className: "ops-td-actions" }, [
          el("button", {
            type: "button",
            className: "ops-btn ops-btn--secondary",
            style: "padding: 3px 8px; font-size: 11px;",
            textContent: "Inspect",
            on: {
              click: () => openSupportDrawer(s.id),
            },
          }),
        ]),
      ]);
      tbody.appendChild(tr);
    }
    updateSupportSelectAllCheckbox(filtered);
    updateSupportBulkButtons();
  }

  function updateSupportBulkButtons() {
    const resolveBtn = document.getElementById("support-resolve-selected");
    const deleteBtn = document.getElementById("support-delete-selected");
    const count = state.selectedSupport.size;

    if (resolveBtn) {
      resolveBtn.disabled = count === 0;
      const span = resolveBtn.querySelector("span");
      if (span) span.textContent = count > 0 ? `Resolve (${count})` : "Resolve Selected";
    }
    if (deleteBtn) {
      deleteBtn.disabled = count === 0;
      const span = deleteBtn.querySelector("span");
      if (span) span.textContent = count > 0 ? `Delete (${count})` : "Delete Selected";
    }
  }

  function updateSupportSelectAllCheckbox(items) {
    const selectAll = document.getElementById("support-select-all");
    if (!selectAll) return;
    const list = items || state.support || [];
    if (list.length === 0) {
      selectAll.checked = false;
      selectAll.indeterminate = false;
      return;
    }
    let selectedCount = 0;
    for (const item of list) {
      if (state.selectedSupport.has(item.id)) selectedCount++;
    }
    if (selectedCount === 0) {
      selectAll.checked = false;
      selectAll.indeterminate = false;
    } else if (selectedCount === list.length) {
      selectAll.checked = true;
      selectAll.indeterminate = false;
    } else {
      selectAll.checked = false;
      selectAll.indeterminate = true;
    }
  }

  async function openSupportDrawer(ticketId) {
    const drawer = document.getElementById("support-dialog");
    const detailEl = document.getElementById("support-detail");
    const notesList = document.getElementById("support-notes-list");
    if (!drawer || !detailEl) return;
    clearElement(detailEl);
    if (notesList) clearElement(notesList);

    try {
      const data = await api(`admin/support/detail?id=${encodeURIComponent(ticketId)}`);
      state.activeSupportDetail = data;
      const t = data.ticket || {};
      const notes = data.notes || [];

      detailEl.appendChild(el("div", { className: "ops-detail-row" }, [
        el("span", { textContent: "Ticket ID / Kind" }),
        el("strong", { className: "ops-mono", textContent: `${t.ticket_id || t.id} (${t.type || t.kind || "support"})` }),
      ]));
      detailEl.appendChild(el("div", { className: "ops-detail-row" }, [
        el("span", { textContent: "Title / Subject" }),
        el("strong", { textContent: t.title || t.request_title || "No Title" }),
      ]));
      detailEl.appendChild(el("div", { className: "ops-detail-row" }, [
        el("span", { textContent: "Details / Message" }),
        el("p", { style: "margin: 0; line-height: 1.5; color: var(--text-secondary);", textContent: t.description || t.details || "No details provided." }),
      ]));
      detailEl.appendChild(el("div", { className: "ops-detail-row" }, [
        el("span", { textContent: "Contact / Platform" }),
        el("strong", { className: "ops-mono", textContent: `${t.contact || t.contact_handle || "None"} (${t.platform || "unknown"})` }),
      ]));
      detailEl.appendChild(el("div", { className: "ops-detail-row" }, [
        el("span", { textContent: "Application ID / Executable" }),
        el("code", { className: "ops-mono", textContent: t.application_id || t.executable_name || "—" }),
      ]));

      // Render Notes
      if (notesList) {
        if (notes.length === 0) {
          notesList.appendChild(el("div", { className: "ops-subtle ops-mono", style: "font-size: 11px;", textContent: "No internal notes yet." }));
        } else {
          for (const n of notes) {
            notesList.appendChild(el("div", { className: "ops-support-note-item" }, [
              el("div", { style: "display: flex; justify-content: space-between; margin-bottom: 4px; color: var(--label);" }, [
                el("span", { className: "ops-mono", textContent: n.author || "admin" }),
                el("span", { className: "ops-mono", textContent: formatDate(n.created_at) }),
              ]),
              el("div", { textContent: n.body }),
            ]));
          }
        }
      }

      drawer.showModal();
    } catch (err) {
      console.error("Support detail error:", err);
    }
  }

  /* ---------------- Module 6: Detectable Catalog ---------------- */
  async function loadCatalog() {
    try {
      const data = await api("admin/catalog");
      state.catalog = data.campaigns || [];

      const countEl = document.getElementById("catalog-count");
      const verifiedEl = document.getElementById("catalog-verified");

      if (countEl) countEl.textContent = `${state.catalog.length} Campaigns`;
      if (verifiedEl && data.verifiedAt) {
        verifiedEl.textContent = `Mirror Verified: ${formatDate(data.verifiedAt)}`;
      }

      renderCatalogList();
    } catch (err) {
      console.error("Catalog error:", err);
    }
  }

  function computeCampaignStatus(c) {
    if (Number(c.is_live) !== 1) return "DISABLED";
    if (c.ends_at) {
      const end = new Date(c.ends_at).getTime();
      if (!Number.isNaN(end)) {
        if (end < Date.now()) return "EXPIRED";
        if (end - Date.now() <= 72 * 3600 * 1000) return "ENDING_SOON";
      }
    }
    return "LIVE";
  }

  function renderCatalogList() {
    const list = document.getElementById("catalog-list");
    if (!list) return;
    clearElement(list);

    let filtered = state.catalog;
    if (state.catalogFilter !== "all") {
      filtered = filtered.filter((c) => {
        const s = (c.computedStatus || computeCampaignStatus(c)).toLowerCase();
        return s === state.catalogFilter.toLowerCase();
      });
    }

    if (filtered.length === 0) {
      list.appendChild(el("div", { className: "ops-subtle ops-mono", style: "padding: 24px; text-align: center;" }, "No campaigns match the filter."));
      return;
    }

    for (const c of filtered) {
      const status = c.computedStatus || computeCampaignStatus(c);
      let badgeClass = "ops-status-badge--active";
      if (status === "EXPIRED") badgeClass = "ops-status-badge--banned";
      else if (status === "ENDING_SOON") badgeClass = "ops-status-badge--quarantined";
      else if (status === "DISABLED") badgeClass = "ops-status-badge--muted";

      const card = el("div", { className: "ops-catalog-card" }, [
        el("div", { className: "ops-catalog-head" }, [
          el("div", {}, [
            el("h4", { className: "ops-catalog-title", textContent: c.name }),
            el("div", { className: "ops-catalog-category", textContent: c.category || "General" }),
          ]),
          el("span", { className: `ops-status-badge ${badgeClass}`, textContent: status }),
        ]),
        el("div", { className: "ops-catalog-meta" }, [
          el("div", { textContent: `Quest: ${c.quest_title}` }),
          el("div", { textContent: `Reward: ${c.quest_reward} · Duration: ${c.quest_duration_minutes || 15}m` }),
          el("div", { style: "color: var(--label);", textContent: `Ends: ${formatDate(c.ends_at)}` }),
        ]),
        el("div", { className: "ops-catalog-foot" }, [
          el("button", {
            type: "button",
            className: "ops-btn ops-btn--secondary",
            style: "padding: 3px 8px; font-size: 11px;",
            textContent: "Edit",
            on: {
              click: () => openCampaignDialog(c),
            },
          }),
          el("button", {
            type: "button",
            className: `ops-btn ${c.is_live ? "ops-btn--danger-ghost" : "ops-btn--secondary"}`,
            style: "padding: 3px 8px; font-size: 11px;",
            textContent: c.is_live ? "Disable" : "Enable",
            on: {
              click: async () => {
                await api("admin/catalog/campaign", {
                  method: "POST",
                  body: { id: c.id, isLive: !c.is_live },
                });
                loadCatalog();
              },
            },
          }),
        ]),
      ]);
      list.appendChild(card);
    }
  }

  function openCampaignDialog(campaign = {}) {
    const dialog = document.getElementById("campaign-dialog");
    if (!dialog) return;

    const idInput = document.getElementById("camp-id");
    const nameInput = document.getElementById("camp-name");
    const catInput = document.getElementById("camp-category");
    const titleInput = document.getElementById("camp-title");
    const rewardInput = document.getElementById("camp-reward");
    const durInput = document.getElementById("camp-duration");
    const endsInput = document.getElementById("camp-ends");
    const liveToggle = document.getElementById("camp-live");

    if (idInput) {
      idInput.value = campaign.id || "";
      idInput.disabled = Boolean(campaign.id);
    }
    if (nameInput) nameInput.value = campaign.name || "";
    if (catInput) catInput.value = campaign.category || "";
    if (titleInput) titleInput.value = campaign.quest_title || "";
    if (rewardInput) rewardInput.value = campaign.quest_reward || "700 Orbs";
    if (durInput) durInput.value = campaign.quest_duration_minutes || 15;
    if (endsInput) endsInput.value = campaign.ends_at || "";
    if (liveToggle) liveToggle.checked = campaign.is_live !== undefined ? Boolean(campaign.is_live) : true;

    dialog.showModal();
  }

  /* ---------------- Module 7: Release & Security Config ---------------- */
  async function loadRelease() {
    try {
      const data = await api("admin/release");
      state.release = data;

      const appVerInput = document.getElementById("release-app");
      const instVerInput = document.getElementById("release-installer");
      const minVerInput = document.getElementById("release-min-version");
      const channelSelect = document.getElementById("release-channel");
      const sigsToggle = document.getElementById("release-require-sigs");
      const passkeyToggle = document.getElementById("release-passkey-auth");
      const steamToggle = document.getElementById("release-steam-auth");
      const googleToggle = document.getElementById("release-google-auth");

      if (appVerInput) appVerInput.value = data.appVersion || "1.8.6";
      if (instVerInput) instVerInput.value = data.installerVersion || "1.8.6";
      if (channelSelect) channelSelect.value = data.channel || "stable";

      const policy = data.releaseConfig || {};
      if (minVerInput) minVerInput.value = policy.minSupportedVersion || "1.8.0";
      if (sigsToggle) sigsToggle.checked = Boolean(policy.requireSignatures);
      if (passkeyToggle) passkeyToggle.checked = policy.passkeyAuthEnabled !== false;
      if (steamToggle) steamToggle.checked = policy.steamAuthEnabled !== false;
      if (googleToggle) googleToggle.checked = policy.googleAuthEnabled !== false;

      // Compliance manifest
      const blockedAppIds = document.getElementById("compliance-blocked");
      const disabledFeatures = document.getElementById("compliance-features");
      const complianceNotice = document.getElementById("compliance-notice");

      const flags = state.flags || {};
      if (blockedAppIds) blockedAppIds.value = Array.isArray(flags.blockedAppIds) ? flags.blockedAppIds.join("\n") : "";
      if (disabledFeatures) disabledFeatures.value = Array.isArray(flags.disabledFeatures) ? flags.disabledFeatures.join("\n") : "";
      if (complianceNotice) complianceNotice.value = flags.complianceNotice || "";
    } catch (err) {
      console.error("Release error:", err);
    }
  }

  /* ---------------- Module 8: Immutable Audit Log ---------------- */
  async function loadAudit() {
    try {
      const data = await api("admin/audit");
      state.auditLogs = data.logs || [];
      renderAuditTable();
    } catch (err) {
      console.error("Audit error:", err);
    }
  }

  function renderAuditTable() {
    const tbody = document.getElementById("audit-body");
    if (!tbody) return;
    clearElement(tbody);

    let filtered = state.auditLogs;
    if (state.auditFilter) {
      const q = state.auditFilter.toLowerCase();
      filtered = filtered.filter(
        (l) =>
          (l.action && l.action.toLowerCase().includes(q)) ||
          (l.actor && l.actor.toLowerCase().includes(q)) ||
          (l.target && l.target.toLowerCase().includes(q)) ||
          (l.detail && l.detail.toLowerCase().includes(q))
      );
    }

    if (filtered.length === 0) {
      tbody.appendChild(el("tr", {}, [
        el("td", { colSpan: 5, style: "text-align: center; padding: 24px; color: var(--muted);" }, "No audit trail records found."),
      ]));
      return;
    }

    for (const l of filtered) {
      const tr = el("tr", {}, [
        el("td", { className: "ops-mono", style: "font-size: 11px;", textContent: formatDate(l.created_at) }),
        el("td", {}, [
          el("span", { className: "ops-status-badge ops-status-badge--muted", textContent: l.action }),
        ]),
        el("td", { className: "ops-mono", style: "font-size: 11px;", textContent: l.actor || "admin" }),
        el("td", { className: "ops-mono", style: "font-size: 11px;", textContent: l.target || "system" }),
        el("td", { style: "max-width: 380px; overflow: hidden; text-overflow: ellipsis;", textContent: l.detail || "—" }),
      ]);
      tbody.appendChild(tr);
    }
  }

  /* ---------------- Security Confirmation Modal ---------------- */
  function confirmSecurityAction(message, onConfirm) {
    const dialog = document.getElementById("confirm-dialog");
    const copyEl = document.getElementById("confirm-copy");
    if (!dialog || !copyEl) return;

    copyEl.textContent = message;
    state.confirmCallback = onConfirm;
    dialog.showModal();
  }

  /* ---------------- Command Palette (⌘K) ---------------- */
  function setupCommandPalette() {
    const dialog = document.getElementById("palette-dialog");
    const input = document.getElementById("palette-input");
    const list = document.getElementById("palette-list");
    const trigger = document.getElementById("palette-trigger");
    const openBtn = document.getElementById("palette-open");

    const commands = [
      { label: "Overview", kicker: "⌘1", run: () => switchSection("overview") },
      { label: "Members & Telemetry", kicker: "⌘2", run: () => switchSection("members") },
      { label: "Abuse, Bans & Anti-Bot Queue", kicker: "⌘3", run: () => switchSection("abuse") },
      { label: "Leaderboard Moderation", kicker: "⌘4", run: () => switchSection("moderation") },
      { label: "Support & Triage", kicker: "⌘5", run: () => switchSection("support") },
      { label: "Detectable Catalog", kicker: "⌘6", run: () => switchSection("catalog") },
      { label: "Release & Security Config", kicker: "⌘7", run: () => switchSection("release") },
      { label: "Immutable Audit Log", kicker: "⌘8", run: () => switchSection("audit") },
      { label: "Verify Active Quests Mirror", kicker: "API", run: () => verifyCatalogMirror() },
      { label: "Export Full Ledger Snapshot", kicker: "DUMP", run: () => exportSnapshot() },
      { label: "Panic: Revoke Sessions", kicker: "SECURITY", run: () => panicRevokeSessions() },
    ];

    function renderPalette(filter = "") {
      clearElement(list);
      const q = filter.toLowerCase().trim();
      const filtered = q ? commands.filter((c) => c.label.toLowerCase().includes(q) || c.kicker.toLowerCase().includes(q)) : commands;

      for (const cmd of filtered) {
        const item = el("div", {
          className: "ops-palette-item",
          on: {
            click: () => {
              dialog.close();
              cmd.run();
            },
          },
        }, [
          el("span", { textContent: cmd.label }),
          el("kbd", { textContent: cmd.kicker }),
        ]);
        list.appendChild(item);
      }
    }

    function openPalette() {
      if (input) input.value = "";
      renderPalette();
      dialog.showModal();
      if (input) input.focus();
    }

    if (trigger) trigger.addEventListener("click", openPalette);
    if (openBtn) openBtn.addEventListener("click", openPalette);

    if (input) {
      input.addEventListener("input", (e) => {
        renderPalette(e.target.value);
      });
    }

    window.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (dialog.open) dialog.close();
        else openPalette();
      }
      if (e.metaKey || e.ctrlKey) {
        const num = parseInt(e.key, 10);
        if (num >= 1 && num <= 8) {
          e.preventDefault();
          const target = Object.keys(SECTIONS)[num - 1];
          if (target) switchSection(target);
        }
      }
    });
  }

  async function verifyCatalogMirror() {
    try {
      const res = await api("admin/catalog/verify", { method: "POST" });
      updateSyncStatus(`Mirror Verified: ${res.checksum.slice(0, 10)}...`, "online");
      if (state.currentSection === "catalog") loadCatalog();
    } catch (err) {
      console.error("Verification failed:", err);
    }
  }

  async function exportSnapshot() {
    try {
      const res = await api("admin/snapshot");
      const blob = new Blob([JSON.stringify(res.snapshot, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `lunarquest-ledger-snapshot-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
    } catch (err) {
      console.error("Export snapshot error:", err);
    }
  }

  async function panicRevokeSessions() {
    confirmSecurityAction("PANIC REVOCATION: Immediately revoke ALL admin sessions across the entire fleet?", async () => {
      try {
        await api("admin/panic-revoke", { method: "POST" });
        showLogin();
      } catch (err) {
        console.error("Panic revoke error:", err);
      }
    });
  }

  /* ---------------- Exports & Accessibility ---------------- */
  function setupExports() {
    const exportJsonBtn = document.getElementById("export-json");
    const exportCsvBtn = document.getElementById("export-csv");

    if (exportJsonBtn) {
      exportJsonBtn.addEventListener("click", () => {
        const payload = {
          section: state.currentSection,
          exportedAt: new Date().toISOString(),
          data: state[state.currentSection] || [],
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `lunarquest-${state.currentSection}-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
      });
    }

    if (exportCsvBtn) {
      exportCsvBtn.addEventListener("click", () => {
        const rows = state[state.currentSection] || [];
        if (!Array.isArray(rows) || rows.length === 0) return;
        const headers = Object.keys(rows[0]);
        const lines = [headers.join(",")];
        for (const row of rows) {
          lines.push(headers.map((h) => JSON.stringify(row[h] ?? "")).join(","));
        }
        const blob = new Blob([lines.join("\n")], { type: "text/csv" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `lunarquest-${state.currentSection}-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
      });
    }
  }

  /* ---------------- Authentication Lifecycle ---------------- */
  function showLogin() {
    state.authenticated = false;
    const loginView = document.getElementById("login-view");
    const dashboard = document.getElementById("dashboard");
    const paletteBtn = document.getElementById("palette-open");
    const logoutBtn = document.getElementById("logout-btn");
    const panicRevokeTop = document.getElementById("panic-revoke-top");

    if (loginView) loginView.hidden = false;
    if (dashboard) dashboard.hidden = true;
    if (paletteBtn) paletteBtn.hidden = true;
    if (logoutBtn) logoutBtn.hidden = true;
    if (panicRevokeTop) panicRevokeTop.hidden = true;
  }

  function showDashboard() {
    state.authenticated = true;
    const loginView = document.getElementById("login-view");
    const dashboard = document.getElementById("dashboard");
    const paletteBtn = document.getElementById("palette-open");
    const logoutBtn = document.getElementById("logout-btn");
    const panicRevokeTop = document.getElementById("panic-revoke-top");

    if (loginView) loginView.hidden = true;
    if (dashboard) dashboard.hidden = false;
    if (paletteBtn) paletteBtn.hidden = false;
    if (logoutBtn) logoutBtn.hidden = false;
    if (panicRevokeTop) panicRevokeTop.hidden = false;

    switchSection("overview");
  }

  async function checkSession() {
    try {
      const data = await api("admin/health");
      if (data && data.success) {
        showDashboard();
      } else {
        showLogin();
      }
    } catch {
      showLogin();
    }
  }

  /* ---------------- Event Listeners & Bootstrapping ---------------- */
  function initEventHandlers() {
    // Navigation Rail clicks
    document.querySelectorAll(".ops-nav-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sec = btn.getAttribute("data-section");
        if (sec) switchSection(sec);
      });
    });

    // Refresh button
    const refreshBtn = document.getElementById("refresh-btn");
    if (refreshBtn) {
      refreshBtn.addEventListener("click", () => {
        loadSectionData(state.currentSection);
      });
    }

    // Diagnostic card dismiss
    const diagDismiss = document.getElementById("diag-dismiss-btn");
    if (diagDismiss) {
      diagDismiss.addEventListener("click", hideDiagnostic);
    }

    // Login form submission
    const loginForm = document.getElementById("login-form");
    const loginStatus = document.getElementById("login-status");
    if (loginForm) {
      loginForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const pwd = document.getElementById("password")?.value || "";
        const panel = document.querySelector(".ops-gate-panel");
        if (loginStatus) {
          loginStatus.textContent = "Verifying...";
          loginStatus.className = "ops-form-status";
        }
        try {
          const res = await api("admin/login", {
            method: "POST",
            body: { password: pwd },
          });
          if (res && res.success) {
            showDashboard();
          }
        } catch (err) {
          if (panel) {
            panel.classList.remove("has-error");
            void panel.offsetWidth;
            panel.classList.add("has-error");
            setTimeout(() => panel.classList.remove("has-error"), 500);
          }
          if (loginStatus) {
            loginStatus.textContent = err.message || "Invalid key.";
            loginStatus.className = "ops-form-status ops-form-status--error";
          }
        }
      });
    }

    // Lock session button
    const logoutBtn = document.getElementById("logout-btn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", async () => {
        try {
          await api("admin/logout", { method: "POST" });
        } catch {}
        showLogin();
      });
    }

    // Panic Revoke Top
    const panicRevokeTop = document.getElementById("panic-revoke-top");
    if (panicRevokeTop) {
      panicRevokeTop.addEventListener("click", panicRevokeSessions);
    }

    // Killswitch toggles
    const ksIngest = document.getElementById("ks-pause-ingestion");
    const ksSupport = document.getElementById("ks-pause-support");
    const ksShadow = document.getElementById("ks-strict-shadow");
    const ksIpc = document.getElementById("ks-ipc-override");

    if (ksIngest) ksIngest.addEventListener("change", (e) => updateConfigFlag("pauseIngestion", e.target.checked));
    if (ksSupport) ksSupport.addEventListener("change", (e) => updateConfigFlag("pauseSupport", e.target.checked));
    if (ksShadow) ksShadow.addEventListener("change", (e) => updateConfigFlag("strictAutoShadowban", e.target.checked));
    if (ksIpc) ksIpc.addEventListener("change", (e) => updateConfigFlag("emergencyIpcOverride", e.target.checked));

    // Killswitch buttons
    const snapshotBtn = document.getElementById("snapshot-export");
    const ksVerifyBtn = document.getElementById("killswitch-verify");
    if (snapshotBtn) snapshotBtn.addEventListener("click", exportSnapshot);
    if (ksVerifyBtn) ksVerifyBtn.addEventListener("click", verifyCatalogMirror);

    // Member Filters
    document.querySelectorAll("[data-member-status]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-member-status]").forEach((b) => b.setAttribute("aria-pressed", "false"));
        btn.setAttribute("aria-pressed", "true");
        state.membersFilter.status = btn.getAttribute("data-member-status") || "all";
        loadMembers();
      });
    });

    document.querySelectorAll("[data-member-os]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-member-os]").forEach((b) => b.setAttribute("aria-pressed", "false"));
        btn.setAttribute("aria-pressed", "true");
        state.membersFilter.os = btn.getAttribute("data-member-os") || "all";
        loadMembers();
      });
    });

    const memberSearch = document.getElementById("member-search");
    if (memberSearch) {
      let timeout;
      memberSearch.addEventListener("input", (e) => {
        clearTimeout(timeout);
        timeout = setTimeout(() => {
          state.membersFilter.q = e.target.value.trim();
          loadMembers();
        }, 200);
      });
    }

    const memberSort = document.getElementById("member-sort");
    if (memberSort) {
      memberSort.addEventListener("change", (e) => {
        state.membersFilter.sort = e.target.value;
        loadMembers();
      });
    }

    const membersRefresh = document.getElementById("members-refresh");
    if (membersRefresh) membersRefresh.addEventListener("click", loadMembers);

    const memberSelectAll = document.getElementById("member-select-all");
    if (memberSelectAll) {
      memberSelectAll.addEventListener("change", (e) => {
        const list = state.members || [];
        if (e.target.checked) {
          list.forEach((m) => state.selectedMembers.add(m.id));
        } else {
          list.forEach((m) => state.selectedMembers.delete(m.id));
        }
        renderMembersTable();
        updateBulkBanButton();
      });
    }

    // Bulk Ban
    const bulkBanBtn = document.getElementById("members-bulk-ban");
    if (bulkBanBtn) {
      bulkBanBtn.addEventListener("click", () => {
        const count = state.selectedMembers.size;
        confirmSecurityAction(`Permanently ban ${count} selected members and wipe all quest scores?`, async () => {
          await api("admin/bans/bulk", {
            method: "POST",
            body: { userIds: Array.from(state.selectedMembers), mode: "PERM", reason: "Bulk administrative moderation" },
          });
          state.selectedMembers.clear();
          updateBulkBanButton();
          loadMembers();
        });
      });
    }

    // Ban Form
    const banForm = document.getElementById("ban-form");
    const banStatus = document.getElementById("ban-status");
    const banModeSelect = document.getElementById("ban-mode");
    const banDurationWrap = document.getElementById("ban-duration-wrap");

    if (banModeSelect && banDurationWrap) {
      banModeSelect.addEventListener("change", (e) => {
        banDurationWrap.hidden = e.target.value !== "TEMP";
      });
    }

    if (banForm) {
      banForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const mode = document.getElementById("ban-mode")?.value || "TEMP";
        const duration = document.getElementById("ban-duration")?.value || "24h";
        const target = document.getElementById("ban-target")?.value.trim() || "";
        const reason = document.getElementById("ban-reason")?.value.trim() || "";

        if (banStatus) banStatus.textContent = "Applying sanction...";

        try {
          const body = { mode, duration, reason };
          if (target.startsWith("usr_") || target.length < 32) {
            body.userId = target;
          } else {
            body.deviceHash = target;
          }
          await api("admin/bans", { method: "POST", body });
          if (banStatus) {
            banStatus.textContent = "Sanction successfully applied.";
            banStatus.className = "ops-form-status ops-form-status--success";
          }
          banForm.reset();
          loadBans();
        } catch (err) {
          if (banStatus) {
            banStatus.textContent = err.message || "Failed to apply sanction.";
            banStatus.className = "ops-form-status ops-form-status--error";
          }
        }
      });
    }

    // Filter Add Form
    const filterForm = document.getElementById("filter-add-form");
    if (filterForm) {
      filterForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const pattern = document.getElementById("filter-pattern")?.value.trim() || "";
        const kind = document.getElementById("filter-kind")?.value || "handle";
        if (pattern) {
          await api("admin/filters", { method: "POST", body: { pattern, kind } });
          filterForm.reset();
          loadFilters();
        }
      });
    }

    // Moderation Filters
    document.querySelectorAll("[data-mod-status]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-mod-status]").forEach((b) => b.setAttribute("aria-pressed", "false"));
        btn.setAttribute("aria-pressed", "true");
        state.moderationFilter.status = btn.getAttribute("data-mod-status") || "all";
        loadModeration();
      });
    });

    const modSearch = document.getElementById("moderation-search");
    if (modSearch) {
      let timeout;
      modSearch.addEventListener("input", (e) => {
        clearTimeout(timeout);
        timeout = setTimeout(() => {
          state.moderationFilter.q = e.target.value.trim();
          loadModeration();
        }, 200);
      });
    }

    const modRefresh = document.getElementById("moderation-refresh");
    if (modRefresh) modRefresh.addEventListener("click", loadModeration);

    // Support Filters
    document.querySelectorAll("[data-support-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-support-filter]").forEach((b) => b.setAttribute("aria-pressed", "false"));
        btn.setAttribute("aria-pressed", "true");
        state.supportFilter.status = btn.getAttribute("data-support-filter") || "open";
        loadSupport();
      });
    });

    const supSearch = document.getElementById("support-search");
    if (supSearch) {
      supSearch.addEventListener("input", (e) => {
        state.supportFilter.q = e.target.value.trim();
        renderSupportTable();
      });
    }

    const supportSelectAll = document.getElementById("support-select-all");
    if (supportSelectAll) {
      supportSelectAll.addEventListener("change", (e) => {
        let filtered = state.support || [];
        if (state.supportFilter.q) {
          const q = state.supportFilter.q.toLowerCase();
          filtered = filtered.filter(
            (s) =>
              (s.ticket_id && s.ticket_id.toLowerCase().includes(q)) ||
              (s.title && s.title.toLowerCase().includes(q)) ||
              (s.request_title && s.request_title.toLowerCase().includes(q)) ||
              (s.contact && s.contact.toLowerCase().includes(q)) ||
              (s.contact_handle && s.contact_handle.toLowerCase().includes(q)) ||
              (s.application_id && s.application_id.toLowerCase().includes(q))
          );
        }
        if (e.target.checked) {
          filtered.forEach((s) => state.selectedSupport.add(s.id));
        } else {
          filtered.forEach((s) => state.selectedSupport.delete(s.id));
        }
        renderSupportTable();
        updateSupportBulkButtons();
      });
    }

    // Support Bulk Actions
    const supResolveBtn = document.getElementById("support-resolve-selected");
    const supDeleteBtn = document.getElementById("support-delete-selected");

    if (supResolveBtn) {
      supResolveBtn.addEventListener("click", async () => {
        await api("admin/support/status", {
          method: "POST",
          body: { ids: Array.from(state.selectedSupport), status: "resolved" },
        });
        state.selectedSupport.clear();
        updateSupportBulkButtons();
        loadSupport();
      });
    }

    if (supDeleteBtn) {
      supDeleteBtn.addEventListener("click", () => {
        confirmSecurityAction(`Permanently delete ${state.selectedSupport.size} support requests?`, async () => {
          await api("admin/support/delete", {
            method: "POST",
            body: { ids: Array.from(state.selectedSupport) },
          });
          state.selectedSupport.clear();
          updateSupportBulkButtons();
          loadSupport();
        });
      });
    }

    // Support Note Form
    const noteForm = document.getElementById("support-note-form");
    if (noteForm) {
      noteForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const input = document.getElementById("support-note-input");
        const bodyText = input?.value.trim() || "";
        const ticket = state.activeSupportDetail?.ticket;
        if (bodyText && ticket) {
          await api("admin/support/notes", {
            method: "POST",
            body: { id: ticket.id, body: bodyText },
          });
          if (input) input.value = "";
          openSupportDrawer(ticket.id);
        }
      });
    }

    // Catalog Actions
    const catAddBtn = document.getElementById("catalog-add-btn");
    const catVerifyBtn = document.getElementById("catalog-verify");

    if (catAddBtn) catAddBtn.addEventListener("click", () => openCampaignDialog());
    if (catVerifyBtn) catVerifyBtn.addEventListener("click", verifyCatalogMirror);

    document.querySelectorAll("[data-catalog-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-catalog-filter]").forEach((b) => b.setAttribute("aria-pressed", "false"));
        btn.setAttribute("aria-pressed", "true");
        state.catalogFilter = btn.getAttribute("data-catalog-filter") || "all";
        renderCatalogList();
      });
    });

    const campaignForm = document.getElementById("campaign-form");
    if (campaignForm) {
      campaignForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const id = document.getElementById("camp-id")?.value.trim() || "";
        const name = document.getElementById("camp-name")?.value.trim() || "";
        const category = document.getElementById("camp-category")?.value.trim() || "";
        const questTitle = document.getElementById("camp-title")?.value.trim() || "";
        const questReward = document.getElementById("camp-reward")?.value.trim() || "700 Orbs";
        const questDurationMinutes = parseInt(document.getElementById("camp-duration")?.value || "15", 10);
        const endsAt = document.getElementById("camp-ends")?.value.trim() || "";
        const isLive = document.getElementById("camp-live")?.checked;

        await api("admin/catalog/campaign", {
          method: "POST",
          body: { id, name, category, questTitle, questReward, questDurationMinutes, endsAt, isLive },
        });

        const dialog = document.getElementById("campaign-dialog");
        if (dialog) dialog.close();
        loadCatalog();
      });
    }

    // Release Forms
    const releaseForm = document.getElementById("release-form");
    const releaseStatus = document.getElementById("release-status");
    if (releaseForm) {
      releaseForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const appVersion = document.getElementById("release-app")?.value.trim() || "";
        const installerVersion = document.getElementById("release-installer")?.value.trim() || "";
        const minSupportedVersion = document.getElementById("release-min-version")?.value.trim() || "";
        const channel = document.getElementById("release-channel")?.value || "stable";
        const requireSignatures = Boolean(document.getElementById("release-require-sigs")?.checked);
        const passkeyAuthEnabled = Boolean(document.getElementById("release-passkey-auth")?.checked);
        const steamAuthEnabled = Boolean(document.getElementById("release-steam-auth")?.checked);
        const googleAuthEnabled = Boolean(document.getElementById("release-google-auth")?.checked);

        if (releaseStatus) releaseStatus.textContent = "Updating release policy...";

        try {
          await api("admin/release", {
            method: "POST",
            body: {
              appVersion,
              installerVersion,
              channel,
              releaseConfig: {
                minSupportedVersion,
                requireSignatures,
                passkeyAuthEnabled,
                steamAuthEnabled,
                googleAuthEnabled,
              },
            },
          });
          if (releaseStatus) {
            releaseStatus.textContent = "Release policy successfully committed to edge.";
            releaseStatus.className = "ops-form-status ops-form-status--success";
          }
          loadRelease();
        } catch (err) {
          if (releaseStatus) {
            releaseStatus.textContent = err.message || "Failed to update release configuration.";
            releaseStatus.className = "ops-form-status ops-form-status--error";
          }
        }
      });
    }

    const complianceForm = document.getElementById("compliance-form");
    const complianceStatus = document.getElementById("compliance-status");
    if (complianceForm) {
      complianceForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const blockedText = document.getElementById("compliance-blocked")?.value || "";
        const featuresText = document.getElementById("compliance-features")?.value || "";
        const complianceNotice = document.getElementById("compliance-notice")?.value.trim() || "";

        const blockedAppIds = blockedText.split("\n").map((s) => s.trim()).filter(Boolean);
        const disabledFeatures = featuresText.split("\n").map((s) => s.trim()).filter(Boolean);

        if (complianceStatus) complianceStatus.textContent = "Broadcasting compliance manifest...";

        try {
          await api("admin/config", {
            method: "POST",
            body: { blockedAppIds, disabledFeatures, complianceNotice },
          });
          if (complianceStatus) {
            complianceStatus.textContent = "Compliance manifest successfully signed and deployed.";
            complianceStatus.className = "ops-form-status ops-form-status--success";
          }
          loadRelease();
        } catch (err) {
          if (complianceStatus) {
            complianceStatus.textContent = err.message || "Failed to deploy compliance manifest.";
            complianceStatus.className = "ops-form-status ops-form-status--error";
          }
        }
      });
    }

    // Audit Search
    const auditSearch = document.getElementById("audit-search");
    if (auditSearch) {
      auditSearch.addEventListener("input", (e) => {
        state.auditFilter = e.target.value.trim();
        renderAuditTable();
      });
    }

    const auditRefresh = document.getElementById("audit-refresh");
    if (auditRefresh) auditRefresh.addEventListener("click", loadAudit);

    // Modal Close buttons
    document.querySelectorAll("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const dialogId = btn.getAttribute("data-close");
        const dialog = document.getElementById(dialogId);
        if (dialog) dialog.close();
      });
    });

    // Diagnostic card actions
    const retryBtn = document.getElementById("diag-retry-btn");
    if (retryBtn) {
      retryBtn.addEventListener("click", async () => {
        if (typeof state.activeRetryFn === "function") {
          try {
            await state.activeRetryFn();
            hideDiagnostic();
          } catch {}
        }
      });
    }
    const dismissBtn = document.getElementById("diag-dismiss-btn");
    if (dismissBtn) {
      dismissBtn.addEventListener("click", hideDiagnostic);
    }

    // Security Confirmation Modal Action
    const confirmActionBtn = document.getElementById("confirm-action");
    if (confirmActionBtn) {
      confirmActionBtn.addEventListener("click", async () => {
        const dialog = document.getElementById("confirm-dialog");
        if (dialog) dialog.close();
        if (typeof state.confirmCallback === "function") {
          try {
            await state.confirmCallback();
          } catch (err) {
            console.error("Action error:", err);
          }
        }
      });
    }

    // Member Drawer Actions
    const unbanBtn = document.getElementById("action-unban");
    const shadowBtn = document.getElementById("action-shadow");
    const tempBtn = document.getElementById("action-temp");
    const hwidBtn = document.getElementById("action-hwid");
    const clawbackBtn = document.getElementById("action-clawback");
    const purgeBtn = document.getElementById("action-purge");

    if (unbanBtn) {
      unbanBtn.addEventListener("click", () => {
        const m = state.activeMember;
        if (!m) return;
        confirmSecurityAction(`Lift all bans, hardware suspensions, and clear abuse flags for ${m.displayName || m.handle || "this user"}?`, async () => {
          await api("admin/members/action", { method: "POST", body: { userId: m.id, action: "unban" } });
          const drawer = document.getElementById("member-dialog");
          if (drawer) drawer.close();
          loadMembers();
          loadBans();
        });
      });
    }

    if (shadowBtn) {
      shadowBtn.addEventListener("click", () => {
        const m = state.activeMember;
        if (!m) return;
        confirmSecurityAction("Issue silent shadow-ban on this account?", async () => {
          await api("admin/members/action", { method: "POST", body: { userId: m.id, action: "shadow_ban", reason: "Administrative shadow ban" } });
          const drawer = document.getElementById("member-dialog");
          if (drawer) drawer.close();
          loadMembers();
        });
      });
    }
    if (tempBtn) {
      tempBtn.addEventListener("click", () => {
        const m = state.activeMember;
        if (!m) return;
        confirmSecurityAction("Issue 24-hour temporary timeout on this account?", async () => {
          await api("admin/members/action", { method: "POST", body: { userId: m.id, action: "temp_ban", duration: "24h", reason: "24h temporary sanction" } });
          const drawer = document.getElementById("member-dialog");
          if (drawer) drawer.close();
          loadMembers();
        });
      });
    }
    if (hwidBtn) {
      hwidBtn.addEventListener("click", () => {
        const m = state.activeMember;
        if (!m) return;
        confirmSecurityAction("Issue irreversible permanent ban and hardware challenge?", async () => {
          await api("admin/members/action", { method: "POST", body: { userId: m.id, action: "hwid_ban", reason: "Permanent hardware sanction" } });
          const drawer = document.getElementById("member-dialog");
          if (drawer) drawer.close();
          loadMembers();
        });
      });
    }
    if (clawbackBtn) {
      clawbackBtn.addEventListener("click", () => {
        const m = state.activeMember;
        if (!m) return;
        confirmSecurityAction("Zero out fraudulent quest scores and purge public edge cache?", async () => {
          await api("admin/members/action", { method: "POST", body: { userId: m.id, action: "clawback", reason: "Score clawback" } });
          const drawer = document.getElementById("member-dialog");
          if (drawer) drawer.close();
          loadMembers();
        });
      });
    }
    if (purgeBtn) {
      purgeBtn.addEventListener("click", () => {
        const m = state.activeMember;
        if (!m) return;
        confirmSecurityAction("GDPR Full Profile Erase: Permanently delete member from all 5 ledger tables?", async () => {
          await api("admin/members/action", { method: "POST", body: { userId: m.id, action: "purge", reason: "GDPR Erase" } });
          const drawer = document.getElementById("member-dialog");
          if (drawer) drawer.close();
          loadMembers();
        });
      });
    }

    // Support Drawer Actions
    const triagedBtn = document.getElementById("support-detail-triaged");
    const resolvedBtn = document.getElementById("support-detail-resolved");
    const catalogShortcutBtn = document.getElementById("support-catalog-shortcut");

    if (triagedBtn) {
      triagedBtn.addEventListener("click", async () => {
        const t = state.activeSupportDetail?.ticket;
        if (!t) return;
        await api("admin/support/status", { method: "POST", body: { id: t.id, status: "triaged" } });
        const drawer = document.getElementById("support-dialog");
        if (drawer) drawer.close();
        loadSupport();
      });
    }
    if (resolvedBtn) {
      resolvedBtn.addEventListener("click", async () => {
        const t = state.activeSupportDetail?.ticket;
        if (!t) return;
        await api("admin/support/status", { method: "POST", body: { id: t.id, status: "resolved" } });
        const drawer = document.getElementById("support-dialog");
        if (drawer) drawer.close();
        loadSupport();
      });
    }
    if (catalogShortcutBtn) {
      catalogShortcutBtn.addEventListener("click", () => {
        const t = state.activeSupportDetail?.ticket;
        const gameTitle = t?.title || t?.request_title || "";
        const drawer = document.getElementById("support-dialog");
        if (drawer) drawer.close();
        switchSection("catalog");
        openCampaignDialog({
          name: gameTitle,
          id: gameTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
          category: "Game Request",
          questTitle: `Play ${gameTitle || "Game"}`,
        });
      });
    }

    setupCommandPalette();
    setupExports();
  }

  /* ---------------- Main Initialization ---------------- */
  window.addEventListener("DOMContentLoaded", () => {
    initEventHandlers();
    checkSession();
  });
})();
