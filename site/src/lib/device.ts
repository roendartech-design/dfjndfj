export type DeviceKind = "phone" | "tablet" | "tv" | "desktop" | "unknown";

export interface DeviceSignals {
  userAgent?: string;
  maxTouchPoints?: number;
  viewportWidth?: number;
}

const TV_PATTERN =
  /smart-?tv|smarttv|googletv|android tv|hbbtv|netcast|viera|bravia|roku|apple ?tv|fire ?tv|crkey|aft[bmst]|tizen|web0?s|opera tv|dtv|ce-html|tv safari/;

/**
 * Coarse, local device classification used only to pick a sensible video fit.
 * It reads the user agent already present in the browser; nothing is sent to
 * a server.
 */
export function deviceKindFrom({
  userAgent = "",
  maxTouchPoints = 0,
  viewportWidth = 0,
}: DeviceSignals): DeviceKind {
  const ua = userAgent.toLowerCase();

  if (ua && TV_PATTERN.test(ua)) return "tv";
  if (/ipad|tablet|playbook|silk/.test(ua)) return "tablet";
  if (/macintosh/.test(ua) && maxTouchPoints > 1) return "tablet";
  if (/android/.test(ua) && !/mobile/.test(ua)) return "tablet";
  if (/mobi|iphone|ipod|windows phone|blackberry/.test(ua)) return "phone";
  if (/android/.test(ua)) return "phone";
  if (/windows nt|macintosh|x11|linux|cros/.test(ua)) return "desktop";

  if (viewportWidth > 0) {
    if (viewportWidth < 640) return "phone";
    if (viewportWidth < 1024) return "tablet";
    return "desktop";
  }

  return "unknown";
}

export function detectDeviceKind(): DeviceKind {
  if (typeof navigator === "undefined") return "unknown";
  return deviceKindFrom({
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    viewportWidth: typeof window === "undefined" ? 0 : window.innerWidth,
  });
}

/** Auto fills phones and letterboxes everything else. */
export function resolveVideoFit(
  preference: "auto" | "cover" | "contain",
  deviceKind: DeviceKind | string | null,
): "cover" | "contain" {
  if (preference !== "auto") return preference;
  return deviceKind === "phone" ? "cover" : "contain";
}
