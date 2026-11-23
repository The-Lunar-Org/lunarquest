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
      ? "http://localhost:8790/"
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
      href: "https://lunarquest.pages.dev/releases/LunarQuest_2.0.1_aarch64.dmg",
      title: "Download for macOS",
      iconSvg: '<path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.38c.62-.75 1.04-1.8 0.92-2.85-.9.04-1.99.6-2.63 1.35-.58.67-1.09 1.74-.95 2.77.99.08 2.03-.52 2.66-1.27z"/>',
      viewBox: "0 0 24 24",
      fill: "currentColor",
      stroke: "none"
    },
    win: {
      href: "https://lunarquest.pages.dev/releases/LunarQuest_2.0.1_x64-setup.exe",
      title: "Download for Windows",
      iconSvg: '<path d="M0 3.449L9.75 2.1v9.451H0m10.949-9.602L24 0v11.4H10.949M0 12.6h9.75v9.451L0 20.699M10.949 12.6H24V24l-12.902-1.799"/>',
      viewBox: "0 0 24 24",
      fill: "currentColor",
      stroke: "none"
    },
    linux: {
      href: "https://lunarquest.pages.dev/releases/LunarQuest_2.0.1_amd64.deb",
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
