/** Client helpers for the optional server-side SITE_PASSWORD gate. */

import { readJson, writeJson } from "../storage/local";

export interface GateStatus {
  enabled: boolean;
  unlocked: boolean;
}

export function getGateStatus(): Promise<GateStatus> {
  return fetch("/.netlify/functions/gate?action=status").then(async (response) => {
    const data = (await response.json().catch(() => ({}))) as GateStatus;
    if (!response.ok) throw new Error("Could not check the site lock.");
    return data;
  });
}

export async function unlockWithPassword(password: string): Promise<boolean> {
  const response = await fetch("/.netlify/functions/gate?action=login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password }),
  });
  return response.ok;
}

export interface AccountResult {
  ok: boolean;
  error?: string;
  plan?: string;
  expiry?: number;
}

export interface LicenseResult extends AccountResult {}

/** A random per-browser id used to bind a license key to this device. */
export function getDeviceId(): string {
  const existing = readJson<string | null>("hwid", null);
  if (existing) return existing;
  const id =
    typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
  writeJson("hwid", id);
  return id;
}

/** Validates a license key; on success the server sets the gate cookie. */
export async function unlockWithLicense(key: string): Promise<LicenseResult> {
  try {
    const response = await fetch("/.netlify/functions/license", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "validate", key, hwid: getDeviceId() }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      valid?: boolean;
      message?: string;
      error?: string;
      plan?: string;
      expiry?: number;
    };
    if (!response.ok) return { ok: false, error: data.message ?? data.error ?? "Could not check this license key." };
    if (!data.valid) return { ok: false, error: data.message ?? "That license key is not valid." };
    return { ok: true, plan: data.plan, expiry: data.expiry };
  } catch {
    return { ok: false, error: "Could not reach MaceFlix. Check your connection." };
  }
}

/** Signs in with the username/password created by the account tool. */
export async function loginWithAccount(username: string, password: string): Promise<AccountResult> {
  try {
    const response = await fetch("/.netlify/functions/license", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "login", username, password }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      valid?: boolean;
      message?: string;
      error?: string;
      plan?: string;
      expiry?: number;
    };
    if (!response.ok) return { ok: false, error: data.message ?? data.error ?? "Could not sign in." };
    if (!data.valid) return { ok: false, error: data.message ?? "Wrong username or password." };
    return { ok: true, plan: data.plan, expiry: data.expiry };
  } catch {
    return { ok: false, error: "Could not reach MaceFlix. Check your connection." };
  }
}
