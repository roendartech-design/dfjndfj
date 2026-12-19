import { createGateCookie, gateEnabled, safeEqual } from "../shared/gate.mjs";
import {
  accountToken,
  cookieTtlMs,
  generateKey,
  hashPassword,
  licenseState,
  loadData,
  normalizeKey,
  normalizeUsername,
  nowSec,
  saveData,
  sha256,
  verifyPassword,
} from "../shared/licenses.mjs";
import nodemailer from "nodemailer";

/**
 * MaceFlix license API.
 *
 * Same HTTP contract as the original license.js, so the account tool keeps
 * working:
 *
 *   POST { action: "validate", key, hwid }
 *     -> { valid, plan?, expiry?, message }
 *     On success it also sets the signed gate cookie when the site gate is
 *     configured, so the same key unlocks the web app.
 *
 *   Admin actions (header x-admin-token: ADMIN_PASSWORD):
 *     admin_create { amount, plan, durationDays } -> { created }
 *     admin_revoke { key }                        -> { revoked }
 *     admin_reset_hwid { key }                    -> { reset }
 *     admin_list                                  -> { licenses }
 *     admin_email { to, key, build }               -> { sent }
 *
 * Licenses live in Netlify Blobs, or in a gitignored local file during
 * `vite dev`. ADMIN_PASSWORD has no safe default in production.
 */

function json(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });
}

function adminPassword() {
  return process.env.ADMIN_PASSWORD || "MACEONTOP";
}

function isAdmin(req) {
  const provided = req.headers.get("x-admin-token") ?? "";
  return safeEqual(sha256(provided), sha256(adminPassword()));
}

async function sendMail(to, subject, text) {
  const host = process.env.SMTP_HOST || "smtp.gmail.com";
  const port = Number(process.env.SMTP_PORT) || 587;
  const user = process.env.SMTP_USERNAME || process.env.SMTP_USER;
  const pass = (process.env.SMTP_PASSWORD || process.env.SMTP_PASS || "").replace(/\s+/g, "");
  const from = process.env.SMTP_FROM || user;
  const tls = process.env.SMTP_TLS !== "false";
  if (!user || !pass) throw new Error("SMTP is not configured on this deployment.");
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: tls && port !== 465,
    auth: { user, pass },
  });
  await transporter.sendMail({ from, to, subject, text });
}

/** Sets the signed gate cookie when the gate is configured, bounded by expiry. */
async function unlockHeaders(license) {
  if (!gateEnabled() && !process.env.GATE_SECRET) return {};
  return { "set-cookie": await createGateCookie(cookieTtlMs(license)) };
}

export default async function handler(req) {
  if (req.method !== "POST" && req.method !== "GET") {
    return json(405, { error: "Method not allowed" });
  }

  const url = new URL(req.url);
  let body = {};
  if (req.method === "POST") {
    try {
      body = (await req.json()) ?? {};
    } catch {
      return json(400, { error: "Invalid JSON body" });
    }
  }
  const action = body.action || url.searchParams.get("action") || "";

  const clientIp =
    req.headers.get("x-nf-client-connection-ip") ||
    (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() ||
    "";

  try {
    if (clientIp) {
      const ipData = await loadData();
      const blocked = Array.isArray(ipData.blockedIps) ? ipData.blockedIps : [];
      if (blocked.includes(clientIp)) {
        return json(403, {
          valid: false,
          error: "This IP address is blocked. Contact @HisenOG for support.",
        });
      }
    }
    /* -- Device validation (APK + account tool + site) ------------------- */
    if (action === "validate") {
      const key = normalizeKey(body.key);
      const hwid = String(body.hwid ?? "").trim().toLowerCase();
      if (!key || !hwid) return json(400, { valid: false, message: "Missing key or device id" });

      const data = await loadData();
      const license = data.licenses.find((item) => item.key === key);
      const state = licenseState(license);
      if (state !== "active" && state !== "used") {
        await new Promise((resolve) => setTimeout(resolve, 250));
        const message =
          state === "deleted"
            ? "This license was deleted. Contact @HisenOG for support."
            : state === "revoked"
              ? "This license was revoked. Contact @HisenOG for support."
              : state === "expired"
                ? "This license has expired. Renew with @HisenOG on Telegram."
                : "Invalid license key. Check it or contact @HisenOG.";
        return json(200, { valid: false, message });
      }

      if (license.hwidBanned) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        return json(200, { valid: false, message: "This device has been blocked. Contact @HisenOG for support." });
      }

      if (!license.shared && license.hwid && license.hwid.toLowerCase() !== hwid) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        return json(200, { valid: false, message: "HWID doesn't match. Ask @HisenOG for a HWID reset." });
      }
      license.lastIp = clientIp;
      if (!license.shared && !license.hwid) {
        license.hwid = hwid;
        license.boundAt = nowSec();
      }
      await saveData(data);

      return json(
        200,
        {
          valid: true,
          plan: license.plan || "standard",
          expiry: license.expiry || 0,
          message: "OK",
        },
        await unlockHeaders(license),
      );
    }

    /* -- Account sign-in (username + password from the account tool) ------ */
    if (action === "login") {
      const username = normalizeUsername(body.username);
      const password = String(body.password ?? "");
      if (!username || !password) {
        return json(400, { valid: false, message: "Missing username or password" });
      }

      const data = await loadData();
      const license = data.licenses.find(
        (item) => item.username && normalizeUsername(item.username) === username,
      );
      const state = licenseState(license);

      if (!license || state === "revoked" || state === "expired" || !verifyPassword(password, license.passwordHash)) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        const message =
          state === "deleted"
            ? "This account was deleted. Contact @HisenOG for support."
            : state === "expired"
              ? "This account has expired. Renew with @HisenOG on Telegram."
              : state === "revoked"
                ? "This account was revoked. Contact @HisenOG for support."
                : "Wrong username or password";
        return json(200, { valid: false, message });
      }

      if (license.hwidBanned) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        return json(200, { valid: false, message: "This account is blocked. Contact @HisenOG for support." });
      }

      license.lastLoginAt = nowSec();
      await saveData(data);

      return json(
        200,
        {
          valid: true,
          username: license.username,
          plan: license.plan || "standard",
          expiry: license.expiry || 0,
          session: accountToken(username, license.passwordHash),
          message: "OK",
        },
        await unlockHeaders(license),
      );
    }

    /* -- Session re-check: proves a login happened, then re-reads the record. */
    if (action === "session") {
      const username = normalizeUsername(body.username);
      const token = String(body.token ?? "");
      if (!username || !token) return json(400, { valid: false, message: "Missing account details" });

      const data = await loadData();
      const license = data.licenses.find(
        (item) => item.username && normalizeUsername(item.username) === username,
      );
      const state = licenseState(license);
      const expected = license ? accountToken(username, license.passwordHash) : "";

      if (
        !license ||
        state === "revoked" ||
        state === "expired" ||
        state === "deleted" ||
        license.hwidBanned ||
        !safeEqual(token, expected)
      ) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        const message = !license
          ? "This account no longer exists. Contact @HisenOG for support."
          : state === "deleted"
            ? "This account was deleted. Contact @HisenOG for support."
            : state === "expired"
              ? "This account has expired. Renew with @HisenOG on Telegram."
              : state === "revoked"
                ? "This account was revoked. Contact @HisenOG for support."
                : license.hwidBanned
                  ? "This account is blocked. Contact @HisenOG for support."
                  : "Your session is no longer valid. Sign in again.";
        return json(200, { valid: false, message });
      }

      license.lastLoginAt = nowSec();
      await saveData(data);
      return json(
        200,
        {
          valid: true,
          username: license.username,
          plan: license.plan || "standard",
          expiry: license.expiry || 0,
          message: "OK",
        },
        await unlockHeaders(license),
      );
    }

    /* -- Admin endpoints -------------------------------------------------- */
    if (action.startsWith("admin_")) {
      if (!isAdmin(req)) return json(401, { error: "Unauthorized" });

      const data = await loadData();

      if (action === "admin_create") {
        const amount = Math.max(1, Math.min(100, parseInt(body.amount, 10) || 1));
        const plan = String(body.plan || "standard").slice(0, 32);
        const requestedDays = parseInt(body.durationDays, 10) || 0; // 0 = lifetime
        const shared = Boolean(body.shared);
        // Trial (shared) keys are usable by everyone and capped at 3 days.
        const durationDays = shared ? Math.max(1, Math.min(3, requestedDays || 3)) : requestedDays;
        const expiry = durationDays > 0 ? nowSec() + durationDays * 86400 : 0;
        const created = [];
        for (let i = 0; i < amount; i += 1) {
          let key = generateKey();
          while (data.licenses.some((item) => item.key === key)) key = generateKey();
          const license = {
            key,
            plan,
            expiry,
            hwid: "",
            shared,
            status: "active",
            createdAt: nowSec(),
          };
          data.licenses.push(license);
          created.push(license);
        }
        await saveData(data);
        return json(200, { created });
      }

      /* Account tool sync: register/update a license with the site. */
      if (action === "admin_upsert_license") {
        const key = normalizeKey(body.key);
        if (!key) return json(400, { error: "key is required" });
        let license = data.licenses.find((item) => item.key === key);
        if (!license) {
          license = { key, plan: "standard", expiry: 0, hwid: "", status: "active", createdAt: nowSec() };
          data.licenses.push(license);
        }
        if (body.plan !== undefined) license.plan = String(body.plan || "standard").slice(0, 32);
        if (body.expiry !== undefined) license.expiry = Math.max(0, parseInt(body.expiry, 10) || 0);
        if (body.status === "revoked") {
          license.status = "revoked";
          license.revokedAt = nowSec();
        } else if (body.status === "active") {
          license.status = "active";
          license.revokedAt = null;
        }
        if (typeof body.hwid === "string") license.hwid = body.hwid.trim().toLowerCase().slice(0, 128);
        if (body.note !== undefined) license.note = String(body.note).slice(0, 200);
        await saveData(data);
        return json(200, {
          license: { key: license.key, plan: license.plan, expiry: license.expiry, status: license.status },
        });
      }

      /* Account tool sync: create a username/password account for a license. */
      if (action === "admin_create_account") {
        const username = normalizeUsername(body.username);
        const password = String(body.password ?? "");
        if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
          return json(400, { error: "Username: 3-32 characters, letters, numbers, dot, dash or underscore." });
        }
        if (password.length < 6) return json(400, { error: "Password must be at least 6 characters." });
        if (data.licenses.some((item) => item.username && normalizeUsername(item.username) === username)) {
          return json(409, { error: "That username already exists." });
        }

        const key = normalizeKey(body.key || body.licenseKey);
        let license = key ? data.licenses.find((item) => item.key === key) ?? null : null;
        if (!license) {
          const durationDays = parseInt(body.durationDays, 10) || 0;
          let fresh = generateKey();
          while (data.licenses.some((item) => item.key === fresh)) fresh = generateKey();
          license = {
            key: fresh,
            plan: String(body.plan || "standard").slice(0, 32),
            expiry: durationDays > 0 ? nowSec() + durationDays * 86400 : 0,
            hwid: "",
            status: "active",
            createdAt: nowSec(),
          };
          data.licenses.push(license);
        }

        license.username = username;
        license.passwordHash = hashPassword(password);
        if (typeof body.email === "string" && body.email.trim()) license.email = body.email.trim().toLowerCase();
        if (body.plan) license.plan = String(body.plan).slice(0, 32);
        await saveData(data);
        return json(200, {
          account: {
            username,
            plan: license.plan,
            expiry: license.expiry,
            email: license.email ?? null,
          },
          key: license.key,
        });
      }

      if (action === "admin_revoke") {
        const key = normalizeKey(body.key);
        const license = data.licenses.find((item) => item.key === key);
        if (!license) return json(404, { error: "License not found" });
        license.status = "revoked";
        await saveData(data);
        return json(200, { revoked: key });
      }

      if (action === "admin_reset_hwid") {
        const key = normalizeKey(body.key);
        const license = data.licenses.find((item) => item.key === key);
        if (!license) return json(404, { error: "License not found" });
        license.hwid = "";
        license.boundAt = null;
        await saveData(data);
        return json(200, { reset: key });
      }

      if (action === "admin_ban_hwid") {
        const key = normalizeKey(body.key);
        const license = data.licenses.find((item) => item.key === key);
        if (!license) return json(404, { error: "License not found" });
        license.hwidBanned = body.banned !== false;
        license.hwidBannedAt = license.hwidBanned ? nowSec() : null;
        await saveData(data);
        return json(200, { key, banned: license.hwidBanned });
      }

      if (action === "admin_reset_password") {
        const key = normalizeKey(body.key);
        const license = data.licenses.find((item) => item.key === key);
        if (!license) return json(404, { error: "License not found" });
        const password = String(body.password ?? "");
        if (password.length < 6) return json(400, { error: "Password must be at least 6 characters." });
        license.passwordHash = hashPassword(password);
        await saveData(data);
        return json(200, { key, reset: true });
      }

      if (action === "admin_extend") {
        const key = normalizeKey(body.key);
        const license = data.licenses.find((item) => item.key === key);
        if (!license) return json(404, { error: "License not found" });
        const days = Number(body.days);
        if (!Number.isFinite(days) || days === 0) return json(400, { error: "days must be a non-zero number." });
        const base = license.expiry && license.expiry > nowSec() ? license.expiry : nowSec();
        license.expiry = Math.max(0, base + Math.round(days * 86400));
        await saveData(data);
        return json(200, { key, expiry: license.expiry });
      }

      if (action === "admin_delete_account") {
        const key = normalizeKey(body.key);
        const license = data.licenses.find((item) => item.key === key);
        if (!license) return json(404, { error: "License not found" });
        delete license.username;
        delete license.passwordHash;
        await saveData(data);
        return json(200, { key, removed: true });
      }

      if (action === "admin_delete") {
        const key = normalizeKey(body.key);
        const before = data.licenses.length;
        data.licenses = data.licenses.filter((item) => item.key !== key);
        if (data.licenses.length === before) return json(404, { error: "License not found" });
        await saveData(data);
        return json(200, { key, deleted: true });
      }

      if (action === "admin_ban_ip") {
        const ip = String(body.ip || "").trim();
        if (!ip) return json(400, { error: "ip is required" });
        data.blockedIps = Array.isArray(data.blockedIps) ? data.blockedIps : [];
        if (!data.blockedIps.includes(ip)) data.blockedIps.push(ip);
        await saveData(data);
        return json(200, { banned: ip, blockedIps: data.blockedIps });
      }

      if (action === "admin_unban_ip") {
        const ip = String(body.ip || "").trim();
        data.blockedIps = (Array.isArray(data.blockedIps) ? data.blockedIps : []).filter(
          (value) => value !== ip
        );
        await saveData(data);
        return json(200, { unbanned: ip, blockedIps: data.blockedIps });
      }

      if (action === "admin_list") {
        return json(200, {
          licenses: data.licenses.map((license) => {
            const { passwordHash, ...rest } = license;
            return { ...rest, state: licenseState(license) };
          }),
        });
      }

      if (action === "admin_email") {
        const to = String(body.to ?? "").trim();
        const key = normalizeKey(body.key);
        const build = String(body.build || "site");
        const license = data.licenses.find((item) => item.key === key);
        if (!to || !license) return json(400, { error: "Email and license are required" });
        const links = {
          site: process.env.BUILD_SITE_URL || "",
          android: process.env.BUILD_ANDROID_URL || "",
          "android-tv": process.env.BUILD_ANDROID_TV_URL || "",
        };
        const text =
          `Your MaceFlix account\n\n` +
          `License key: ${license.key}\n` +
          `Plan: ${license.plan}\n` +
          `Expiry: ${license.expiry ? new Date(license.expiry * 1000).toUTCString() : "Lifetime"}\n` +
          `Download (${build}): ${links[build] || "ask the seller"}\n\n` +
          `Keep this key private. It locks to the first device that uses it.`;
        await sendMail(to, "Your MaceFlix account", text);
        return json(200, { sent: true });
      }

      return json(400, { error: "Unknown admin action" });
    }

    return json(400, { error: "Unknown action" });
  } catch (error) {
    return json(500, { error: String(error?.message ?? error) });
  }
}
