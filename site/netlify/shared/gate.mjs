/**
 * Shared helpers for the optional SITE_PASSWORD gate.
 *
 * When SITE_PASSWORD is set in the environment, visitors must enter it once
 * and receive an HttpOnly cookie signed with HMAC-SHA256. The password itself
 * never reaches the browser bundle.
 */

const COOKIE_NAME = "maceflix_gate";
const encoder = new TextEncoder();

export function gateEnabled() {
  return Boolean(process.env.SITE_PASSWORD);
}

function gateSecret() {
  return process.env.GATE_SECRET || process.env.SITE_PASSWORD || "";
}

export function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (name) out[name] = decodeURIComponent(value);
  }
  return out;
}

export function safeEqual(a, b) {
  const max = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < max; i += 1) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

async function sign(message) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(gateSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function createGateCookie(ttlMs = 1000 * 60 * 60 * 24 * 30) {
  const expires = Date.now() + ttlMs;
  const signature = await sign(String(expires));
  const maxAge = Math.floor(ttlMs / 1000);
  const deployed = Boolean(process.env.CONTEXT) || (process.env.URL ?? "").startsWith("https");
  const secure = deployed ? "; Secure" : "";
  return `${COOKIE_NAME}=${expires}.${signature}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export async function verifyGateCookie(header) {
  if (!gateEnabled()) return true;
  const raw = parseCookies(header)[COOKIE_NAME];
  if (!raw) return false;
  const [expiresRaw, signature] = raw.split(".");
  const expires = Number(expiresRaw);
  if (!expires || !signature || Number.isNaN(expires) || expires < Date.now()) return false;
  return safeEqual(await sign(expiresRaw ?? ""), signature);
}
