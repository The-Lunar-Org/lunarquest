# ACCESSIBILITY STATEMENT

**Published by Project Lunar**
**Last Reviewed:** November 17, 2026
**Applies to:** LunarQuest desktop application, website, community leaderboard, admin console, and browser extension.

---

## 1. OUR COMMITMENT

LunarQuest is committed to being usable by people with visual, motor, vestibular, auditory, and cognitive disabilities. We build accessibility into the product structure itself rather than layering a third-party overlay on top of it.

This statement describes our conformance target, the controls we provide, and how to tell us where we fall short. It is published in line with the transparency expectations of the **European Accessibility Act (Directive (EU) 2019/882)**, the **Web Accessibility Directive**, and the **Rights of Persons with Disabilities Act (RPwD)**.

---

## 2. CONFORMANCE TARGET

We design and test against **WCAG 2.2 Level AA** and the **WAI-ARIA 1.2** authoring practices.

| Principle | What we implement |
|:---|:---|
| Perceivable | Text alternatives for icon-only controls and diagrams, live regions for status changes, no information carried by colour alone, support for 200% text scaling. |
| Operable | Full keyboard operation, visible focus rings, skip links on every surface, no drag-only interactions, 24×24 px minimum targets. |
| Understandable | Consistent landmarks and headings, explicit `Auto / On / Off` accessibility settings, plain-language legal documents. |
| Robust | Semantic HTML, native `<dialog>` modals, explicit ARIA roles, tested with VoiceOver, NVDA, and JAWS. |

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

- **Reduced motion:** `Auto (OS)` / `On` / `Off`. When enabled, tilt, radar sweeps, pulsing dots, and sliding transitions are replaced with near-instant opacity states.
- **High contrast:** `Auto (OS)` / `On` / `Off`. Hairlines are lifted to a visible weight and secondary text is raised to AAA contrast.
- **Text size:** `Default (100%)` / `Large (115%)` / `Larger (130%)`. Layout reflows rather than clipping.

These settings override the operating-system flags and are stored locally on your device.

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

- **Report an accessibility barrier:** email `contact.theraj01@gmail.com` with the page or screen, the assistive technology you use, and what you expected.
- **Request a change:** open an issue on the official repository issue tracker.
- **Data controls:** opt in or out of the community leaderboard at any time in Settings → Privacy, and erase your public record self-serve from Settings → Privacy or the leaderboard website. No email is required.

We aim to acknowledge accessibility reports and prioritise fixes in the next patch release.
