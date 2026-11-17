import { RELEASE_BASE_URL } from "../content";

export const DOWNLOAD_UNAVAILABLE_EVENT = "lunarquest:download-unavailable";

export interface DownloadUnavailableDetail {
  url: string;
  fileName: string;
}

/** Turn a release path into an absolute URL rooted at the configured release host. */
export function resolveDownloadUrl(href: string): string {
  if (/^https?:\/\//i.test(href)) return href;
  if (href.startsWith("/")) return href;
  return `${RELEASE_BASE_URL}/${href.replace(/^\.?\//, "")}`;
}

export function fileNameFromHref(href: string): string {
  const clean = href.split("?")[0].split("#")[0];
  return clean.substring(clean.lastIndexOf("/") + 1);
}

function triggerDownload(url: string, fileName: string) {
  const anchor = document.createElement("a");
  anchor.href = url;
  if (fileName) anchor.download = fileName;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

function reportUnavailable(url: string, fileName: string) {
  window.dispatchEvent(
    new CustomEvent<DownloadUnavailableDetail>(DOWNLOAD_UNAVAILABLE_EVENT, {
      detail: { url, fileName },
    })
  );
}

/**
 * Verify the artifact exists before navigating. If the host returns a definitive 404/410 (or an
 * HTML SPA fallback instead of a binary), open the on-page fallback dialog instead of a dead link.
 * Network/CORS/405 failures fall through to a normal download so valid links are never blocked.
 */
export async function requestDownload(href: string, fileName?: string): Promise<void> {
  const url = resolveDownloadUrl(href);
  const name = fileName || fileNameFromHref(url);

  try {
    const response = await fetch(url, { method: "HEAD" });
    const type = (response.headers.get("content-type") || "").toLowerCase();
    const looksMissing = response.status === 404 || response.status === 410;
    const looksLikePage = response.ok && type.includes("text/html");
    if (looksMissing || looksLikePage) {
      reportUnavailable(url, name);
      return;
    }
    if (response.ok) {
      triggerDownload(url, name);
      return;
    }
    // 403 / 405 / other: let the browser handle it normally.
  } catch {
    // Network or CORS restriction: preserve the normal download attempt.
  }

  triggerDownload(url, name);
}
