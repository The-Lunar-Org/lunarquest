# ACCESSIBILITY STATEMENT

**Published and Maintained by The Lunar Org (https://github.com/The-Lunar-Org)**
**Last Revised:** November 21, 2026
**Effective Date:** November 21, 2026
**Applies to:** LunarQuest desktop application (v1.8.5+), website, community leaderboard, admin console, and the LunarQuest Video Shield browser extension.

---

## 1. OUR COMMITMENT

LunarQuest is committed to being usable by people with visual, motor, vestibular, auditory, and cognitive disabilities. We build accessibility into the product structure itself rather than layering a third-party overlay on top of it.

This statement describes our conformance target, the controls we provide, and how to tell us where we fall short. It is published in line with the transparency expectations of the **European Accessibility Act (Directive (EU) 2019/882)**, the **Web Accessibility Directive**, and the **Rights of Persons with Disabilities Act (RPwD)**.

---

## 2. CONFORMANCE TARGET

We design and test against **WCAG 2.2 Level AA** and the **WAI-ARIA 1.2** authoring practices. This target is aligned with international accessibility standards, including **EN 301 549** (European Union), the **Americans with Disabilities Act (ADA)** and Section 508 (United States), and **India's Rights of Persons with Disabilities Act, 2016 (RPwD Act)** together with **IS 17802** (India).

| Principle | What we implement |
|:---|:---|
| Perceivable | Text alternatives for icon-only controls and diagrams, live regions for status changes, no information carried by colour alone, **200% text zoom reflow**, native **High Contrast** mode with ≥ 7:1 AAA text contrast plus explicit text status badges. |
| Operable | Full keyboard operation (`Tab`, `Enter`, `Escape`, roving focus, skip links), visible focus rings, no drag-only interactions, 24×24 px minimum targets. |
| Understandable | Consistent landmarks and headings, explicit `Auto / On / Off` accessibility settings, plain-language legal documents. |
| Robust | Semantic HTML, native `<dialog>` modals, explicit ARIA landmarks and live regions, tested with **VoiceOver**, **NVDA**, and **JAWS**. |

Formal conformance is a continuing effort. Where a section below lists a known limitation, we say so rather than claiming completeness.

---

## 3. KEYBOARD OPERATION

Every interactive control can be reached and operated without a pointing device.

| Shortcut | Action |
|:---|:---|
| `Tab` / `Shift+Tab` | Move focus forward / backward. Focus is trapped inside an open dialog. |
| `Enter` / `Space` | Activate the focused button, link, switch, or tab. |
| `Escape` | Close the active dialog or dismiss the open menu, restoring focus to the control that opened it. |
| `Arrow Up` / `Arrow Down` | Move between items in a list, tab strip, or command palette. |
| `Home` / `End` | Jump to the first / last item in the focused list. |
| `⌘K` / `Ctrl+K` | Open the in-app command palette and search jumps. |
| `⌘⇧B` / `Ctrl+Shift+B` | Show the browser bookmarks bar (used by the Video Shield setup). |

A **Skip to main content** link is the first focusable element on the website, the leaderboard, the admin console, and the desktop application.

---

## 4. ACCESSIBILITY SETTINGS

### Desktop application — Settings → Appearance → Accessibility

- **Reduced motion:** `Auto (OS)` / `On` / `Off`. When enabled, 3D scroll tilt, radar sweeps, pulsing dots, and sliding transforms are replaced with near-instant opacity states — a vestibular and photosensitive-epilepsy safeguard.
- **High contrast:** `Auto (OS)` / `On` / `Off`. Hairlines are lifted to a visible weight, secondary text reaches **≥ 7:1 AAA contrast**, and status dots always carry an explicit `[ACTIVE]` / `[OFFLINE]`-style text label.
- **Text size:** `Default (100%)` / `Large (115%)` / `Larger (130%)`. Layout reflows rather than clipping; the app remains usable at **200%** browser or OS zoom.

These settings override the operating-system flags and are stored locally on your device.

### Video Shield — keyboard-only setup

The Video Shield ships as an unpacked MV3 extension and is fully loadable with the keyboard: **Export extension folder**, then open `chrome://extensions`, enable Developer mode, choose **Load unpacked**, and select the folder. No dragging, bookmark editing, or mouse-only step is required.

### Website — footer → Accessibility preferences

The same three controls are available on the public site without an account, and persist locally.

### Audio-optional feedback

The 15-minute quest claim chime is always paired with a visual signal: an inline **Ready to claim** badge and a window/taskbar title badge. Audio is never the only completion signal.

---

## 5. KNOWN LIMITATIONS

- The bundled browser extension relies on Chrome's extension popup, whose focus behaviour is controlled by the browser; we mirror each state with text and `aria-checked`.
- Discord's own quest interface is third-party software outside our control.
- Diagram-heavy marketing visuals carry text summaries, but do not provide long-description equivalents for every decorative hairline.

We are auditing and remediating these items in subsequent patch releases.

---

## 6. FEEDBACK AND SELF-SERVICE

- **Report an accessibility barrier or request an accommodation:** email `contact.theraj01@gmail.com` with the page or screen, the assistive technology you use, and what you expected.
- **In-app:** **Settings → Support and report desk** delivers the report directly to our triage queue.
- **Response commitment:** we acknowledge accessibility feedback and accommodation requests within **forty-eight (48) hours**, and prioritise verified barriers in the next patch release.
- **Data controls:** opt in or out of the community leaderboard at any time in Settings → Privacy, and erase your public record self-serve from Settings → Privacy or the leaderboard website. No email is required.
