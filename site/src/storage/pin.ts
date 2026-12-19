import type { PinRecord } from "../domain";

const UNLOCK_SESSION_KEY = "maceflix:unlocked";
const encoder = new TextEncoder();

export function isUnlockedInSession(): boolean {
  try {
    return sessionStorage.getItem(UNLOCK_SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

export function markUnlockedInSession(): void {
  try {
    sessionStorage.setItem(UNLOCK_SESSION_KEY, "1");
  } catch {
    /* session storage can be blocked */
  }
}

export function clearSessionUnlock(): void {
  try {
    sessionStorage.removeItem(UNLOCK_SESSION_KEY);
  } catch {
    /* ignore */
  }
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(`maceflix:${salt}:${pin}`));
  return toHex(digest);
}

export async function createPinRecord(pin: string): Promise<PinRecord> {
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const salt = Array.from(saltBytes)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  return { salt, hash: await hashPin(pin, salt) };
}

export async function verifyPin(pin: string, record: PinRecord | null): Promise<boolean> {
  if (!record) return true;
  const hash = await hashPin(pin, record.salt);
  // Constant-time-ish comparison.
  if (hash.length !== record.hash.length) return false;
  let diff = 0;
  for (let i = 0; i < hash.length; i += 1) diff |= hash.charCodeAt(i) ^ record.hash.charCodeAt(i);
  return diff === 0;
}

export function isValidPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}
