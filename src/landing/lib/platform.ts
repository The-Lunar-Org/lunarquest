import { useEffect, useState } from "react";
import type { PlatformKey } from "../content";

export type DetectedPlatform = PlatformKey | "unknown";

function detectPlatform(): DetectedPlatform {
  if (typeof navigator === "undefined") return "unknown";

  const userAgent = navigator.userAgent.toLowerCase();
  if (/android|iphone|ipad|ipod/.test(userAgent)) return "unknown";

  const clientHintPlatform = (
    navigator as Navigator & { userAgentData?: { platform?: string } }
  ).userAgentData?.platform?.toLowerCase();

  const platform = (clientHintPlatform || navigator.platform || "").toLowerCase();
  if (platform.includes("mac") || userAgent.includes("mac os")) return "macos";
  if (platform.includes("win") || userAgent.includes("windows")) return "windows";
  if (platform.includes("linux") || userAgent.includes("linux")) return "linux";
  return "unknown";
}

export function useDetectedPlatform(): DetectedPlatform {
  const [platform, setPlatform] = useState<DetectedPlatform>("unknown");

  useEffect(() => {
    setPlatform(detectPlatform());
  }, []);

  return platform;
}
