/**
 * Installer download headers.
 *
 * Browsers and SmartScreen behave far better when an executable download is labelled with an
 * explicit, correct media type and attachment disposition instead of being guessed from bytes or
 * falling back to `application/octet-stream`. Only versioned, signature-checked artifacts are
 * served through these paths; the filename is sanitised before it reaches the header.
 */

const TYPES = [
  [/\.msi$/i, "application/x-msi"],
  [/\.exe$/i, "application/vnd.microsoft.portable-executable"],
  [/\.dmg$/i, "application/x-apple-diskimage"],
  [/\.deb$/i, "application/vnd.debian.binary-package"],
  [/\.rpm$/i, "application/x-rpm"],
  [/\.appimage$/i, "application/octet-stream"],
  [/\.zip$/i, "application/zip"],
  [/\.tar\.gz$/i, "application/gzip"],
];

export function installerContentType(pathname) {
  for (const [pattern, type] of TYPES) {
    if (pattern.test(pathname)) return type;
  }
  return null;
}

export function installerFileName(pathname) {
  const raw = String(pathname || "").split("/").pop() || "installer";
  return /^[A-Za-z0-9._-]+$/.test(raw) ? raw : "installer";
}

/**
 * Rewrite a successful static response with explicit installer headers. The original body is
 * streamed through unchanged; ETag, Content-Length, and range headers are preserved because the
 * source Headers object is copied before the explicit fields are set.
 */
export function withInstallerHeaders(response, pathname) {
  const contentType = installerContentType(pathname);
  if (!contentType || response.status !== 200) return response;
  const headers = new Headers(response.headers);
  headers.set("Content-Type", contentType);
  headers.set("Content-Disposition", `attachment; filename="${installerFileName(pathname)}"`);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  return new Response(response.body, { status: 200, headers });
}

export const __securityInternals = { TYPES };
