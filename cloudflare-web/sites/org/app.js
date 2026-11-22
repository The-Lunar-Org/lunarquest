/**
 * The Lunar Org — Interactive Shell & Deep Dive Animation Controller
 */
(function () {
  "use strict";

  const body = document.body;
  const sheet = document.getElementById("deep-sheet");
  const scrim = document.getElementById("deep-scrim");
  const closeBtn = document.getElementById("sheet-close-btn");
  const exploreBtn = document.getElementById("hero-explore-btn");
  const cueBtn = document.getElementById("cue-deep-dive-btn");
  const navBtn = document.getElementById("nav-deep-dive-btn");
  const dragRail = document.getElementById("sheet-drag-rail");

  let isOpen = false;
  let startY = 0;
  let currentTranslateY = 0;
  let isDragging = false;

  function openDeepDive() {
    if (isOpen) return;
    isOpen = true;
    body.classList.add("deep-active");
    sheet.setAttribute("aria-hidden", "false");
    sheet.style.transform = "";
  }

  function closeDeepDive() {
    if (!isOpen) return;
    isOpen = false;
    body.classList.remove("deep-active");
    sheet.setAttribute("aria-hidden", "true");
    sheet.style.transform = "";
  }

  function toggleDeepDive() {
    if (isOpen) {
      closeDeepDive();
    } else {
      openDeepDive();
    }
  }

  // Click triggers
  if (exploreBtn) exploreBtn.addEventListener("click", openDeepDive);
  if (cueBtn) cueBtn.addEventListener("click", openDeepDive);
  if (navBtn) navBtn.addEventListener("click", toggleDeepDive);
  const navDownloadPill = document.getElementById("nav-download-pill");
  if (navDownloadPill) navDownloadPill.addEventListener("click", openDeepDive);
  if (closeBtn) closeBtn.addEventListener("click", closeDeepDive);
  if (scrim) scrim.addEventListener("click", closeDeepDive);

  // Auto-detect visitor OS to give subtle specular emphasis to matching pill
  const userAgent = navigator.userAgent.toLowerCase();
  let detectedPlatform = "mac";
  if (userAgent.includes("win")) {
    detectedPlatform = "win";
  } else if (userAgent.includes("linux")) {
    detectedPlatform = "linux";
  }
  const matchingPill = document.getElementById(`pill-${detectedPlatform}`);
  if (matchingPill) {
    matchingPill.style.borderColor = "rgba(255, 255, 255, 0.45)";
    matchingPill.style.background = "rgba(255, 255, 255, 0.08)";
    matchingPill.style.boxShadow = "0 14px 38px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.3)";
  }

  // Auto-open if URL has hash or query parameter (for deep linking / preview)
  if (window.location.search.includes("deep") || window.location.hash === "#deep") {
    setTimeout(openDeepDive, 100);
  }

  // Keyboard shortcut: ESC to dismiss
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isOpen) {
      closeDeepDive();
    }
  });

  // Mouse Wheel / Trackpad Scroll on Hero:
  // If user scrolls down while on the default hero, fluidly open Deep Dive
  let scrollDeltaAccumulator = 0;
  window.addEventListener(
    "wheel",
    (e) => {
      if (isOpen) return;
      if (e.deltaY > 25) {
        scrollDeltaAccumulator += e.deltaY;
        if (scrollDeltaAccumulator > 50) {
          scrollDeltaAccumulator = 0;
          openDeepDive();
        }
      } else {
        scrollDeltaAccumulator = 0;
      }
    },
    { passive: true }
  );

  // Touch / Drag down to dismiss on mobile & touch displays
  if (dragRail) {
    dragRail.addEventListener(
      "touchstart",
      (e) => {
        if (!isOpen) return;
        startY = e.touches[0].clientY;
        isDragging = true;
        sheet.style.transition = "none";
      },
      { passive: true }
    );

    window.addEventListener(
      "touchmove",
      (e) => {
        if (!isDragging) return;
        const delta = e.touches[0].clientY - startY;
        if (delta > 0) {
          currentTranslateY = delta;
          sheet.style.transform = `translateY(${delta}px)`;
        }
      },
      { passive: true }
    );

    window.addEventListener("touchend", () => {
      if (!isDragging) return;
      isDragging = false;
      sheet.style.transition = "";
      if (currentTranslateY > 120) {
        closeDeepDive();
      } else {
        sheet.style.transform = "";
      }
      currentTranslateY = 0;
    });
  }
})();
