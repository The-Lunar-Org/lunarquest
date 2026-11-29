/**
 * Overlay stack for the Mission Control console.
 *
 * Keeps exactly one "top" dialog for Escape/Tab routing, and applies the global
 * background state (inert + aria-hidden + scroll lock) once while any dialog is open.
 */

const stack: string[] = [];

let saved: { htmlOverflow: string; bodyOverflow: string; bodyPaddingRight: string } | null = null;

function shell(): HTMLElement | null {
  return document.getElementById("mc-shell");
}

function lockBackground() {
  if (typeof document === "undefined" || saved) return;
  const html = document.documentElement;
  const body = document.body;
  saved = {
    htmlOverflow: html.style.overflow,
    bodyOverflow: body.style.overflow,
    bodyPaddingRight: body.style.paddingRight,
  };

  const scrollbar = window.innerWidth - html.clientWidth;
  html.style.overflow = "hidden";
  body.style.overflow = "hidden";
  if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;

  // inert first: it moves focus out of the shell before aria-hidden is applied.
  const node = shell();
  if (node) {
    node.setAttribute("inert", "");
    node.setAttribute("aria-hidden", "true");
  }
}

function unlockBackground() {
  if (typeof document === "undefined" || !saved) return;
  const html = document.documentElement;
  const body = document.body;
  html.style.overflow = saved.htmlOverflow;
  body.style.overflow = saved.bodyOverflow;
  body.style.paddingRight = saved.bodyPaddingRight;
  saved = null;

  const node = shell();
  if (node) {
    node.removeAttribute("inert");
    node.removeAttribute("aria-hidden");
  }
}

export function pushOverlay(id: string) {
  if (!stack.includes(id)) stack.push(id);
  if (stack.length === 1) lockBackground();
}

export function popOverlay(id: string) {
  const index = stack.lastIndexOf(id);
  if (index >= 0) stack.splice(index, 1);
  if (stack.length === 0) unlockBackground();
}

/** Only the topmost overlay should react to Escape and trap Tab. */
export function isTopOverlay(id: string): boolean {
  return stack[stack.length - 1] === id;
}

export function overlayDepth(): number {
  return stack.length;
}
