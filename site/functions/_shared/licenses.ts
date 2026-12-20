/**
 * License store shared by the license function.
 *
 * The HTTP contract is unchanged from the Netlify version so the MaceAccountTool
 * keeps working: one JSON document { licenses: [...] } under the "licenses" key
 * of the LICENSES KV namespace.
 */

import type { Env } from "./util.ts";

const DATA_KEY = "licenses";
// Cloudflare Workers Web Crypto rejects PBKDF2 iteration counts above 100,000.
const PBKDF2_ITERATIONS = 100_000;
const encoder = new TextEncoder();

let memoryData: unknown = null;

export function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

export function normalizeKey(key: unknown): string {
  return String(key ?? "").trim().toUpperCase();
}

export function normalizeUsername(username: unknown): string {
  return String(username ?? "").trim().toLowerCase();
}

export function generateKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
  return `MFX-${hex.slice(0, 6)}-${hex.slice(6, 12)}-${hex.slice(12, 18)}-${hex.slice(18, 24)}`;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex: string): Uint8Array {
  const clean = hex.length % 2 ? `0${hex}` : hex;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(String(password)), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    key,
    256,
  );
  return toHex(new Uint8Array(bits));
}

/** PBKDF2 password hash: pbkdf2$<iterations>$<salt hex>$<hash hex> */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${toHex(salt)}$${hash}`;
}

async function verifyLegacyScrypt(password: string, salt: string, expectedHex: string): Promise<boolean> {
  try {
    // Only needed for records created by the old Netlify deployment.
    const { scryptSync } = await import("node:crypto");
    return scryptSync(String(password), salt, 64).toString("hex") === expectedHex;
  } catch {
    return false;
  }
}

export async function verifyPassword(password: string, stored: unknown): Promise<boolean> {
  if (typeof stored !== "string") return false;
  const [scheme, ...rest] = stored.split("$");
  if (scheme === "pbkdf2") {
    const [iterationsRaw, saltHex, hash] = rest;
    const iterations = Number(iterationsRaw);
    if (!iterations || !saltHex || !hash) return false;
    const candidate = await derive(password, fromHex(saltHex), iterations);
    return candidate === hash;
  }
  if (scheme === "scrypt") {
    const [salt, hash] = rest;
    return Boolean(salt && hash) && verifyLegacyScrypt(password, salt, hash);
  }
  return false;
}

export function licenseState(license: any): string {
  if (!license) return "invalid";
  if (license.status === "deleted") return "deleted";
  if (license.status === "revoked") return "revoked";
  if (license.expiry && license.expiry > 0 && license.expiry < nowSec()) return "expired";
  if (license.hwid) return "used";
  return "active";
}

/**
 * Proof that a username/password sign-in happened. It is an HMAC over the
 * username and stored password hash, so it survives extensions but dies when
 * the password is reset or the secret rotates.
 */
export async function accountToken(env: Env, username: string, passwordHash: string | null | undefined): Promise<string> {
  const secret = env.GATE_SECRET || env.ADMIN_PASSWORD || "maceflix";
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`acct:${normalizeUsername(username)}:${passwordHash ?? ""}`),
  );
  return toHex(new Uint8Array(signature));
}

/** Milliseconds until the gate cookie should expire, bounded by the license. */
export function cookieTtlMs(license: any, maxMs = 1000 * 60 * 60 * 24 * 30): number {
  if (!license?.expiry) return maxMs;
  const remaining = license.expiry * 1000 - Date.now();
  return Math.max(60_000, Math.min(maxMs, remaining));
}

/* ------------------------------------------------------------------ */
/* Storage adapter                                                     */
/* ------------------------------------------------------------------ */

export async function loadData(env: Env): Promise<any> {
  if (env.LICENSES) {
    const data = await env.LICENSES.get(DATA_KEY, "json");
    return data ?? { licenses: [] };
  }
  // Local `vite dev` has no KV binding; keep the data for this process only.
  return memoryData ?? { licenses: [] };
}

export async function saveData(env: Env, data: unknown): Promise<void> {
  if (env.LICENSES) {
    await env.LICENSES.put(DATA_KEY, JSON.stringify(data));
    return;
  }
  memoryData = data;
}
