/**
 * Client-side screenshot preparation for support tickets.
 *
 * Every image is decoded, downscaled, and re-encoded through an off-screen canvas. That drops
 * EXIF/GPS metadata entirely and gives the edge a predictable `image/webp` payload. The edge
 * still re-validates magic bytes, dimensions, and byte caps: this is convenience, not trust.
 */

export const MAX_SCREENSHOTS = 3;
export const MAX_SCREENSHOT_BYTES = 1_500_000;
const MAX_SOURCE_BYTES = 24 * 1024 * 1024;
const MAX_DIMENSION = 1920;
const ACCEPTED_RAW_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export interface PreparedScreenshot {
  name: string;
  mime: "image/webp";
  /** Base64 without a data-URL prefix. */
  data: string;
  width: number;
  height: number;
  bytes: number;
  previewUrl: string;
}

function sanitizeName(value: string): string {
  const base = String(value || "")
    .split(/[\\/]/)
    .pop()
    ?.replace(/\.[^.]+$/, "")
    .replace(/[^\w .-]/g, "")
    .trim()
    .slice(0, 64);
  return `${base || "screenshot"}.webp`;
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(offset, offset + chunkSize)));
  }
  return btoa(binary);
}

async function decodeImage(file: Blob): Promise<ImageBitmap> {
  try {
    // `from-image` applies the EXIF orientation while dropping the metadata itself.
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return await createImageBitmap(file);
  }
}

export async function prepareScreenshot(file: File): Promise<PreparedScreenshot> {
  if (!ACCEPTED_RAW_TYPES.has(file.type)) {
    throw new Error("Only PNG, JPEG, or WebP screenshots are supported.");
  }
  if (file.size <= 0) throw new Error("That file is empty.");
  if (file.size > MAX_SOURCE_BYTES) throw new Error("That image is too large to attach.");

  const bitmap = await decodeImage(file);
  const sourceWidth = bitmap.width;
  const sourceHeight = bitmap.height;
  if (sourceWidth < 1 || sourceHeight < 1) {
    bitmap.close?.();
    throw new Error("That image could not be decoded.");
  }

  let scale = Math.min(1, MAX_DIMENSION / Math.max(sourceWidth, sourceHeight));
  let quality = 0.85;
  let blob: Blob | null = null;
  let width = sourceWidth;
  let height = sourceHeight;

  for (let attempt = 0; attempt < 6; attempt += 1) {
    width = Math.max(1, Math.round(sourceWidth * scale));
    height = Math.max(1, Math.round(sourceHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close?.();
      throw new Error("Canvas rendering is unavailable.");
    }
    context.drawImage(bitmap, 0, 0, width, height);
    blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", quality)
    );
    if (blob && blob.size <= MAX_SCREENSHOT_BYTES) break;
    quality = Math.max(0.5, quality - 0.12);
    scale *= 0.82;
  }

  bitmap.close?.();

  if (!blob) throw new Error("This image could not be re-encoded.");
  if (blob.size > MAX_SCREENSHOT_BYTES) {
    throw new Error("This image could not be reduced below 1.5 MB.");
  }

  return {
    name: sanitizeName(file.name),
    mime: "image/webp",
    data: await blobToBase64(blob),
    width,
    height,
    bytes: blob.size,
    previewUrl: URL.createObjectURL(blob),
  };
}

export function revokeScreenshot(previewUrl: string): void {
  try {
    URL.revokeObjectURL(previewUrl);
  } catch {
    // Object URLs are best-effort cleanup.
  }
}

export function formatScreenshotBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
