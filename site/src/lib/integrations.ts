/** Client for the optional server-side integrations (gate + TinyFn). */

async function jsonRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const data = (await response.json().catch(() => ({}))) as T;
  if (!response.ok) {
    throw new Error((data as { error?: string })?.error ?? `Request failed (${response.status}).`);
  }
  return data;
}

export interface GateStatus {
  enabled: boolean;
  unlocked: boolean;
}

export function getGateStatus(): Promise<GateStatus> {
  return jsonRequest<GateStatus>("/.netlify/functions/gate?action=status");
}

export async function unlockWithPassword(password: string): Promise<boolean> {
  const response = await fetch("/.netlify/functions/gate?action=login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password }),
  });
  return response.ok;
}

export interface IntegrationStatus {
  tinyfn: boolean;
  mux: boolean;
}

export function getIntegrationStatus(): Promise<IntegrationStatus> {
  return jsonRequest<IntegrationStatus>("/.netlify/functions/integrations?action=status");
}

export interface DeviceDetectionResult {
  configured: boolean;
  device: unknown;
}

export async function detectDevice(consent: boolean): Promise<DeviceDetectionResult> {
  return jsonRequest<DeviceDetectionResult>("/.netlify/functions/integrations?action=detect-device", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ consent }),
  });
}

/** Turns an unknown TinyFn payload into a coarse device kind. */
export function guessDeviceKind(device: unknown): "phone" | "tablet" | "tv" | "desktop" | "unknown" {
  const text = JSON.stringify(device ?? "").toLowerCase();
  if (/(smart.?tv|\btv\b|television|firetv|androidtv|appletv|roku)/.test(text)) return "tv";
  if (/tablet|ipad/.test(text)) return "tablet";
  if (/phone|mobile|iphone|android/.test(text)) return "phone";
  if (/desktop|laptop|macbook|windows|macos|linux/.test(text)) return "desktop";
  return "unknown";
}
