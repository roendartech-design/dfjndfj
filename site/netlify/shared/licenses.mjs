/**
 * License store shared by the license function.
 *
 * This keeps the data layout and HTTP contract of the original license.js so
 * the MaceAccountTool keeps working: one JSON document { licenses: [...] }
 * under the "licenses" key of the "maceflix-licenses" blob store, keys in the
 * MFX-XXXX-XXXX-XXXX-XXXX format, admin actions behind x-admin-token.
 *
 * Storage:
 *  - Netlify Blobs when the function runs on Netlify (or `netlify dev`).
 *  - A local JSON file under netlify/functions/.data for `vite dev`, which has
 *    no Blobs context. That file is gitignored and never deployed.
 */

import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { getStore } from "@netlify/blobs";

const STORE_NAME = "maceflix-licenses";
const DATA_KEY = "licenses";

export function sha256(text) {
  return createHash("sha256").update(String(text)).digest("hex");
}

export function nowSec() {
  return Math.floor(Date.now() / 1000);
}

export function normalizeKey(key) {
  return String(key ?? "").trim().toUpperCase();
}

export function normalizeUsername(username) {
  return String(username ?? "").trim().toLowerCase();
}

export function generateKey() {
  const part = () => randomBytes(3).toString("hex").toUpperCase();
  return `MFX-${part()}-${part()}-${part()}-${part()}`;
}

/** scrypt password hash: scrypt$<salt hex>$<hash hex> */
export function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(String(password), salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password, stored) {
  if (typeof stored !== "string") return false;
  const [scheme, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const candidate = scryptSync(String(password), salt, 64);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

export function licenseState(license) {
  if (!license) return "invalid";
  if (license.status === "deleted") return "deleted";
  if (license.status === "revoked") return "revoked";
  if (license.expiry && license.expiry > 0 && license.expiry < nowSec()) return "expired";
  if (license.hwid) return "used";
  return "active";
}

/**
 * Proof that a username/password sign-in happened. It is an HMAC over the
 * username and the stored password hash, so it survives extensions but dies
 * when the password is reset or the secret rotates.
 */
export function accountToken(username, passwordHash) {
  const secret = process.env.GATE_SECRET || process.env.ADMIN_PASSWORD || "maceflix";
  return createHmac("sha256", secret)
    .update(`acct:${normalizeUsername(username)}:${passwordHash ?? ""}`)
    .digest("hex");
}

/** Milliseconds until the gate cookie should expire, bounded by the license. */
export function cookieTtlMs(license, maxMs = 1000 * 60 * 60 * 24 * 30) {
  if (!license?.expiry) return maxMs;
  const remaining = license.expiry * 1000 - Date.now();
  return Math.max(60_000, Math.min(maxMs, remaining));
}

/* ------------------------------------------------------------------ */
/* Storage adapter                                                     */
/* ------------------------------------------------------------------ */

async function blobAdapter() {
  const store = getStore({ name: STORE_NAME, consistency: "strong" });
  await store.get(DATA_KEY, { type: "json" }); // proves a Blobs context exists
  return {
    async get() {
      return (await store.get(DATA_KEY, { type: "json" })) ?? null;
    },
    async set(data) {
      await store.setJSON(DATA_KEY, data);
    },
  };
}

async function fileAdapter() {
  const [{ readFile, writeFile, mkdir }, { dirname, join }] = await Promise.all([
    import("node:fs/promises"),
    import("node:path"),
  ]);
  const file = join(process.cwd(), "netlify", "functions", ".data", "licenses.json");
  return {
    async get() {
      try {
        return JSON.parse(await readFile(file, "utf8"));
      } catch {
        return null;
      }
    },
    async set(data) {
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, JSON.stringify(data, null, 2), "utf8");
    },
  };
}

let adapterPromise = null;

function adapter() {
  if (!adapterPromise) {
    adapterPromise = blobAdapter().catch((error) => {
      if (process.env.NETLIFY || process.env.NETLIFY_BLOBS_CONTEXT) throw error;
      return fileAdapter();
    });
  }
  return adapterPromise;
}

export async function loadData() {
  return (await (await adapter()).get()) ?? { licenses: [] };
}

export async function saveData(data) {
  await (await adapter()).set(data);
}
