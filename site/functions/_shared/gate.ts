/**
 * Shared helpers for the optional SITE_PASSWORD gate.
 *
 * When SITE_PASSWORD is set, visitors must enter it once and receive an
 * HttpOnly cookie signed with HMAC-SHA256. The password itself never reaches
 * the browser bundle.
 */

import { isSecure, safeEqual, type Env } from "./util.ts";

const COOKIE_NAME = "maceflix_gate";
const encoder = new TextEncoder();

export function gateEnabled(env: Env): boolean {
  return Boolean(env.SITE_PASSWORD);
}

function gateSecret(env: Env): string {
  return env.GATE_SECRET || env.SITE_PASSWORD || "";
}

export function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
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

async function sign(env: Env, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(gateSecret(env)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function createGateCookie(
  env: Env,
  request: Request,
  ttlMs = 1000 * 60 * 60 * 24 * 30,
): Promise<string> {
  const expires = Date.now() + ttlMs;
  const signature = await sign(env, String(expires));
  const maxAge = Math.floor(ttlMs / 1000);
  const secure = isSecure(request) ? "; Secure" : "";
  return `${COOKIE_NAME}=${expires}.${signature}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export async function verifyGateCookie(env: Env, header: string | null): Promise<boolean> {
  if (!gateEnabled(env)) return true;
  const raw = parseCookies(header)[COOKIE_NAME];
  if (!raw) return false;
  const [expiresRaw, signature] = raw.split(".");
  const expires = Number(expiresRaw);
  if (!expires || !signature || Number.isNaN(expires) || expires < Date.now()) return false;
  return safeEqual(await sign(env, expiresRaw ?? ""), signature);
}
