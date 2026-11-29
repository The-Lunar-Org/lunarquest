/**
 * The Lunar Org — Interactive Shell & Transition Controller
 */
(function () {
  "use strict";

  const body = document.body;
  const cueBtn = document.getElementById("cue-deep-dive-btn");
  const navBtn = document.getElementById("nav-deep-dive-btn");

  const TARGET_URL =
    window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
      ? "http://localhost:8789/"
      : "https://lunarquest.pages.dev/";

  // Smooth cinematic page transition to main interactive website
  function navigateWithTransition(e) {
    if (e) {
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) {
        return; // Allow middle click / new tab opening
      }
      e.preventDefault();
    }

    if (body.classList.contains("page-transitioning-out")) return;
    body.classList.add("page-transitioning-out");

    setTimeout(function () {
      window.location.href = TARGET_URL;
    }, 400);
  }

  // Click triggers for "How it works"
  if (cueBtn) cueBtn.addEventListener("click", navigateWithTransition);
  if (navBtn) navBtn.addEventListener("click", navigateWithTransition);

  // Platform Detection — Keeps ONLY the visitor's detected OS pill
  const OS_CONFIGS = {
    mac: {
      href: "https://lunarquest.pages.dev/releases/LunarQuest_2.1.3_aarch64.dmg",
      title: "Download for macOS",
      iconSvg: '<path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/>',
      viewBox: "0 0 24 24",
      fill: "currentColor",
      stroke: "none"
    },
    win: {
      href: "https://lunarquest.pages.dev/releases/LunarQuest_2.1.3_x64-setup.exe",
      title: "Download for Windows",
      iconSvg: '<path d="M0 3.449L9.75 2.1v9.451H0m10.949-9.602L24 0v11.4H10.949M0 12.6h9.75v9.451L0 20.699M10.949 12.6H24V24l-12.902-1.799"/>',
      viewBox: "0 0 24 24",
      fill: "currentColor",
      stroke: "none"
    },
    linux: {
      href: "https://lunarquest.pages.dev/releases/LunarQuest_2.1.3_amd64.deb",
      title: "Download for Linux",
      iconSvg: '<rect width="20" height="14" x="2" y="3" rx="2"></rect><line x1="8" x2="16" y1="21" y2="21"></line><line x1="12" x2="12" y1="17" y2="21"></line>',
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor"
    }
  };

  const userAgent = navigator.userAgent.toLowerCase();
  let detectedPlatform = "mac";
  if (userAgent.includes("win")) {
    detectedPlatform = "win";
  } else if (userAgent.includes("linux")) {
    detectedPlatform = "linux";
  }

  const pill = document.getElementById("hero-os-pill");
  const icon = document.getElementById("hero-os-icon");
  const title = document.getElementById("hero-os-title");
  const config = OS_CONFIGS[detectedPlatform] || OS_CONFIGS.mac;

  if (pill && config) {
    pill.href = config.href;
    pill.setAttribute("aria-label", config.title);
    if (title) title.textContent = config.title;
    if (icon) {
      icon.innerHTML = config.iconSvg;
      icon.setAttribute("viewBox", config.viewBox);
      if (config.stroke !== "none") {
        icon.setAttribute("stroke", config.stroke);
        icon.setAttribute("stroke-width", "2");
        icon.setAttribute("stroke-linecap", "round");
        icon.setAttribute("stroke-linejoin", "round");
        icon.setAttribute("fill", "none");
      } else {
        icon.setAttribute("fill", config.fill);
        icon.removeAttribute("stroke");
      }
    }
  }

  // Apple-Grade Reactive Liquid Glass Specular Tracker (no tilt)
  const glassPills = document.querySelectorAll(".glass-pill");
  glassPills.forEach((p) => {
    p.addEventListener("pointermove", (e) => {
      const rect = p.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;
      p.style.setProperty("--rx", `${(x * 100).toFixed(1)}%`);
      p.style.setProperty("--ry", `${(y * 100).toFixed(1)}%`);
    });

    p.addEventListener("pointerleave", () => {
      p.style.setProperty("--rx", "50%");
      p.style.setProperty("--ry", "50%");
    });
  });

  // Trackpad / Wheel Scroll on Hero — Glides into main interactive website
  let scrollDeltaAccumulator = 0;
  window.addEventListener(
    "wheel",
    (e) => {
      if (e.deltaY > 15) {
        scrollDeltaAccumulator += e.deltaY;
        if (scrollDeltaAccumulator > 50) {
          scrollDeltaAccumulator = 0;
          navigateWithTransition();
        }
      } else {
        scrollDeltaAccumulator = 0;
      }
    },
    { passive: true }
  );

  // Mobile Swipe Up Gesture
  let touchStartY = 0;
  window.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length > 0) {
        touchStartY = e.touches[0].clientY;
      }
    },
    { passive: true }
  );

  window.addEventListener(
    "touchend",
    (e) => {
      if (e.changedTouches.length > 0) {
        const delta = touchStartY - e.changedTouches[0].clientY;
        if (delta > 60) {
          navigateWithTransition();
        }
      }
    },
    { passive: true }
  );
})();
