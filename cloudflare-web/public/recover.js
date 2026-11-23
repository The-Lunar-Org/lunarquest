/**
 * Hosted Web Recovery Portal Logic.
 * Manages Passkey ceremony, OAuth/OpenID redirects, countdown timer, and deep-link launching.
 */

function base64UrlEncode(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlDecode(str) {
  const clean = String(str || "").replace(/-/g, "+").replace(/_/g, "/");
  const pad = clean.length % 4 === 0 ? clean : clean + "=".repeat(4 - (clean.length % 4));
  const binary = atob(pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function showView(viewId) {
  for (const id of ["view-select", "view-handoff", "view-linked", "view-error"]) {
    const el = document.getElementById(id);
    if (el) el.style.display = id === viewId ? "block" : "none";
  }
}

function launchDeepLink(code) {
  try {
    const deepLink = `lunarquest://auth/claim?code=${encodeURIComponent(code)}`;
    window.location.href = deepLink;
  } catch {}
}

function startCountdown(totalSeconds = 300) {
  let remaining = totalSeconds;
  const bar = document.getElementById("countdown-bar");
  const label = document.getElementById("countdown-label");

  const interval = setInterval(() => {
    remaining--;
    if (remaining <= 0) {
      clearInterval(interval);
      if (bar) bar.style.width = "0%";
      if (label) label.textContent = "CODE EXPIRED";
      return;
    }
    const mins = Math.floor(remaining / 60).toString().padStart(2, "0");
    const secs = (remaining % 60).toString().padStart(2, "0");
    if (label) label.textContent = `EXPIRES IN ${mins}:${secs}`;
    if (bar) bar.style.width = `${(remaining / totalSeconds) * 100}%`;
  }, 1000);
}

function renderHandoff(code) {
  showView("view-handoff");
  const codeEl = document.getElementById("handoff-code");
  if (codeEl) codeEl.textContent = code;

  launchDeepLink(code);
  startCountdown(300);

  const copyBtn = document.getElementById("btn-copy");
  const copyText = document.getElementById("copy-btn-text");
  if (copyBtn) {
    copyBtn.onclick = () => {
      navigator.clipboard?.writeText(code).catch(() => {});
      launchDeepLink(code);
      if (copyText) {
        copyText.textContent = "COPIED TO CLIPBOARD";
        setTimeout(() => {
          copyText.textContent = "Copy Code & Launch App";
        }, 2000);
      }
    };
  }
}

async function handlePasskeyRegistration(challenge) {
  const btn = document.getElementById("btn-passkey");
  if (btn) btn.disabled = true;

  try {
    const challengeBuffer = base64UrlDecode(challenge);
    const credential = await navigator.credentials.create({
      publicKey: {
        challenge: challengeBuffer,
        rp: { name: "LunarQuest", id: window.location.hostname },
        user: {
          id: new Uint8Array(16),
          name: "LunarQuest Runner",
          displayName: "LunarQuest Runner",
        },
        pubKeyCredParams: [
          { alg: -7, type: "public-key" },
          { alg: -257, type: "public-key" },
        ],
        timeout: 300000,
        attestation: "none",
      },
    });

    if (!credential) {
      throw new Error("Passkey registration ceremony cancelled.");
    }

    const response = credential.response;
    const pubKey = typeof response.getPublicKey === "function" ? response.getPublicKey() : null;
    const publicKeySpki = pubKey ? base64UrlEncode(pubKey) : null;
    const rawAuthData = typeof response.getAuthenticatorData === "function" ? response.getAuthenticatorData() : null;
    const authData = rawAuthData ? base64UrlEncode(rawAuthData) : null;
    const finishRes = await fetch("/api/auth/passkey/register/finish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        challenge,
        credentialId: credential.id,
        clientDataJSON: base64UrlEncode(response.clientDataJSON),
        attestationObject: response.attestationObject ? base64UrlEncode(response.attestationObject) : null,
        authenticatorData: authData,
        publicKeySpki: publicKeySpki,
      }),
    });

    const finishData = await finishRes.json();
    if (!finishData.success) {
      throw new Error(finishData.error || "Passkey registration failed.");
    }

    showView("view-linked");
    try {
      window.location.href = "lunarquest://auth/claim?code=LINKED";
    } catch (e) {}
  } catch (err) {
    const errEl = document.getElementById("error-message");
    if (errEl) errEl.textContent = err.message || "Passkey registration failed.";
    showView("view-error");
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function handlePasskeyRecovery() {
  const btn = document.getElementById("btn-passkey");
  if (btn) btn.disabled = true;

  try {
    const startRes = await fetch("/api/auth/passkey/recover/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const startData = await startRes.json();
    if (!startData.success || !startData.challenge) {
      throw new Error(startData.error || "Failed to initiate Passkey authentication.");
    }

    const challengeBuffer = base64UrlDecode(startData.challenge);
    const credential = await navigator.credentials.get({
      publicKey: {
        challenge: challengeBuffer,
        rpId: startData.rpId,
        userVerification: "preferred",
        timeout: 300000,
      },
    });

    if (!credential) {
      throw new Error("Passkey ceremony cancelled.");
    }

    const response = credential.response;
    const finishRes = await fetch("/api/auth/passkey/recover/finish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        challenge: startData.challenge,
        credentialId: credential.id,
        clientDataJSON: base64UrlEncode(response.clientDataJSON),
        authenticatorData: base64UrlEncode(response.authenticatorData),
        signature: base64UrlEncode(response.signature),
      }),
    });

    const finishData = await finishRes.json();
    const handoffCode = finishRes.headers.get("X-LQ-Handoff") || finishData.handoffCode;
    if (!finishData.success || !handoffCode) {
      throw new Error(finishData.error || "Passkey verification rejected.");
    }

    renderHandoff(handoffCode);
  } catch (err) {
    const errEl = document.getElementById("error-message");
    if (errEl) errEl.textContent = err.message || "Passkey authentication failed.";
    showView("view-error");
  } finally {
    if (btn) btn.disabled = false;
  }
}

// Initialization on DOM load
window.addEventListener("DOMContentLoaded", () => {
  const url = new URL(window.location.href);
  const handoffParam = url.searchParams.get("handoff");
  const linkedParam = url.searchParams.get("linked");
  const errorParam = url.searchParams.get("error");
  const modeParam = url.searchParams.get("mode");
  const challengeParam = url.searchParams.get("challenge");
  const deviceHashParam = url.searchParams.get("deviceId") || url.searchParams.get("deviceHash") || "";

  if (errorParam) {
    const errEl = document.getElementById("error-message");
    if (errEl) {
      if (errorParam === "no_linked_account") {
        errEl.textContent = "No LunarQuest account is linked with this provider profile.";
      } else {
        errEl.textContent = decodeURIComponent(errorParam).replace(/_/g, " ");
      }
    }
    showView("view-error");
    return;
  }

  if (linkedParam) {
    showView("view-linked");
    const handoffCode = url.searchParams.get("handoff");
    if (handoffCode) {
      launchDeepLink(handoffCode);
      const codeDisplay = document.getElementById("linked-handoff-code");
      const codeBox = document.getElementById("linked-code-box");
      const copyBtn = document.getElementById("btn-copy-linked");
      const returnBtn = document.getElementById("btn-return-linked");
      if (codeDisplay) codeDisplay.textContent = handoffCode;
      if (codeBox) codeBox.style.display = "block";
      if (copyBtn) {
        copyBtn.style.display = "flex";
        copyBtn.onclick = () => {
          navigator.clipboard?.writeText(handoffCode).catch(() => {});
          launchDeepLink(handoffCode);
          const copyText = document.getElementById("copy-linked-text");
          if (copyText) {
            copyText.textContent = "COPIED TO CLIPBOARD";
            setTimeout(() => {
              copyText.textContent = "Copy Code & Return to App";
            }, 2000);
          }
        };
      }
      if (returnBtn) {
        returnBtn.onclick = () => {
          launchDeepLink(handoffCode);
          setTimeout(() => {
            try { window.close(); } catch {}
          }, 500);
        };
      }
    } else {
      try {
        window.location.href = "lunarquest://auth/claim?code=LINKED";
      } catch (e) {}
    }
    return;
  }

  if (handoffParam) {
    renderHandoff(handoffParam);
    return;
  }

  if (modeParam === "register" && challengeParam) {
    handlePasskeyRegistration(challengeParam);
    return;
  }

  if (modeParam === "link") {
    const titleEl = document.querySelector("#view-select h1");
    const descEl = document.querySelector("#view-select .desc");
    if (titleEl) titleEl.textContent = "Link Identity Provider";
    if (descEl) descEl.textContent = "Select a provider to bind to this LunarQuest installation.";

    document.getElementById("btn-passkey")?.addEventListener("click", () => {
      const errEl = document.getElementById("error-message");
      if (errEl) errEl.textContent = "To link a Passkey, click Link next to Passkey inside the LunarQuest desktop Settings.";
      showView("view-error");
    });
    document.getElementById("btn-steam")?.addEventListener("click", () => {
      window.location.href = `/api/auth/steam/start?mode=link&deviceHash=${encodeURIComponent(deviceHashParam)}`;
    });
    document.getElementById("btn-google")?.addEventListener("click", () => {
      window.location.href = `/api/auth/google/start?mode=link&deviceHash=${encodeURIComponent(deviceHashParam)}`;
    });
    return;
  }

  // Wire buttons for recovery mode
  document.getElementById("btn-passkey")?.addEventListener("click", handlePasskeyRecovery);
  document.getElementById("btn-steam")?.addEventListener("click", () => {
    window.location.href = "/api/auth/steam/start?mode=recover";
  });
  document.getElementById("btn-google")?.addEventListener("click", () => {
    window.location.href = "/api/auth/google/start?mode=recover";
  });
});
