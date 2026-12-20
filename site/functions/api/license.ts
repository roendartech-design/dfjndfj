import { createGateCookie, gateEnabled } from "../_shared/gate.ts";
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
  verifyPassword,
} from "../_shared/licenses.ts";
import { clientIp, isAdmin, json, safeEqual, type Env } from "../_shared/util.ts";
import nodemailer from "nodemailer";

/**
 * MaceFlix license API.
 *
 * POST { action: "validate", key, hwid } -> { valid, plan?, expiry?, message }
 * POST { action: "login", username, password }
 * POST { action: "session", username, token }
 *
 * Admin actions (header x-admin-token: ADMIN_PASSWORD):
 *   admin_create, admin_upsert_license, admin_create_account, admin_revoke,
 *   admin_reset_hwid, admin_ban_hwid, admin_reset_password, admin_extend,
 *   admin_delete_account, admin_delete, admin_ban_ip, admin_unban_ip,
 *   admin_list, admin_email
 */

async function sendMail(env: Env, to: string, subject: string, text: string): Promise<void> {
  const host = env.SMTP_HOST || "smtp.gmail.com";
  const port = Number(env.SMTP_PORT) || 587;
  const user = env.SMTP_USERNAME || env.SMTP_USER;
  const pass = (env.SMTP_PASSWORD || env.SMTP_PASS || "").replace(/\s+/g, "");
  const from = env.SMTP_FROM || user;
  const tls = env.SMTP_TLS !== "false";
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
async function unlockHeaders(env: Env, request: Request, license: any): Promise<Record<string, string>> {
  if (!gateEnabled(env) && !env.GATE_SECRET) return {};
  return { "set-cookie": await createGateCookie(env, request, cookieTtlMs(license)) };
}

export const onRequest = async (context: { request: Request; env: Env }): Promise<Response> => {
  const { request, env } = context;
  if (request.method !== "POST" && request.method !== "GET") {
    return json(405, { error: "Method not allowed" });
  }

  const url = new URL(request.url);
  let body: any = {};
  if (request.method === "POST") {
    try {
      body = (await request.json()) ?? {};
    } catch {
      return json(400, { error: "Invalid JSON body" });
    }
  }
  const action = body.action || url.searchParams.get("action") || "";
  const ip = clientIp(request);

  try {
    if (ip) {
      const ipData = await loadData(env);
      const blocked = Array.isArray(ipData.blockedIps) ? ipData.blockedIps : [];
      if (blocked.includes(ip)) {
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

      const data = await loadData(env);
      const license = data.licenses.find((item: any) => item.key === key);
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
        return json(200, {
          valid: false,
          message: "This device has been blocked. Contact @HisenOG for support.",
        });
      }

      if (!license.shared && license.hwid && license.hwid.toLowerCase() !== hwid) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        return json(200, {
          valid: false,
          message: "HWID doesn't match. Ask @HisenOG for a HWID reset.",
        });
      }
      license.lastIp = ip;
      if (!license.shared && !license.hwid) {
        license.hwid = hwid;
        license.boundAt = nowSec();
      }
      await saveData(env, data);

      return json(
        200,
        { valid: true, plan: license.plan || "standard", expiry: license.expiry || 0, message: "OK" },
        await unlockHeaders(env, request, license),
      );
    }

    /* -- Account sign-in (username + password from the account tool) ------ */
    if (action === "login") {
      const username = normalizeUsername(body.username);
      const password = String(body.password ?? "");
      if (!username || !password) {
        return json(400, { valid: false, message: "Missing username or password" });
      }

      const data = await loadData(env);
      const license = data.licenses.find(
        (item: any) => item.username && normalizeUsername(item.username) === username,
      );
      const state = licenseState(license);

      if (
        !license ||
        state === "revoked" ||
        state === "expired" ||
        !(await verifyPassword(password, license.passwordHash))
      ) {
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
      await saveData(env, data);

      return json(
        200,
        {
          valid: true,
          username: license.username,
          plan: license.plan || "standard",
          expiry: license.expiry || 0,
          session: await accountToken(env, username, license.passwordHash),
          message: "OK",
        },
        await unlockHeaders(env, request, license),
      );
    }

    /* -- Session re-check: proves a login happened, then re-reads the record. */
    if (action === "session") {
      const username = normalizeUsername(body.username);
      const token = String(body.token ?? "");
      if (!username || !token) return json(400, { valid: false, message: "Missing account details" });

      const data = await loadData(env);
      const license = data.licenses.find(
        (item: any) => item.username && normalizeUsername(item.username) === username,
      );
      const state = licenseState(license);
      const expected = license ? await accountToken(env, username, license.passwordHash) : "";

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
      await saveData(env, data);
      return json(
        200,
        {
          valid: true,
          username: license.username,
          plan: license.plan || "standard",
          expiry: license.expiry || 0,
          message: "OK",
        },
        await unlockHeaders(env, request, license),
      );
    }

    /* -- Admin endpoints -------------------------------------------------- */
    if (action.startsWith("admin_")) {
      if (!isAdmin(request, env)) return json(401, { error: "Unauthorized" });

      const data = await loadData(env);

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
          while (data.licenses.some((item: any) => item.key === key)) key = generateKey();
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
        await saveData(env, data);
        return json(200, { created });
      }

      /* Account tool sync: register/update a license with the site. */
      if (action === "admin_upsert_license") {
        const key = normalizeKey(body.key);
        if (!key) return json(400, { error: "key is required" });
        let license = data.licenses.find((item: any) => item.key === key);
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
        if (body.shared !== undefined) {
          license.shared = Boolean(body.shared);
          if (license.shared && license.expiry) {
            const cap = nowSec() + 3 * 86400;
            if (license.expiry > cap) license.expiry = cap;
          }
        }
        await saveData(env, data);
        return json(200, {
          license: { key: license.key, plan: license.plan, expiry: license.expiry, status: license.status },
        });
      }

      /* Account tool sync: create a username/password account for a license. */
      if (action === "admin_create_account") {
        const username = normalizeUsername(body.username);
        const password = String(body.password ?? "");
        if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
          return json(400, {
            error: "Username: 3-32 characters, letters, numbers, dot, dash or underscore.",
          });
        }
        if (password.length < 6) return json(400, { error: "Password must be at least 6 characters." });
        if (data.licenses.some((item: any) => item.username && normalizeUsername(item.username) === username)) {
          return json(409, { error: "That username already exists." });
        }

        const key = normalizeKey(body.key || body.licenseKey);
        let license = key ? data.licenses.find((item: any) => item.key === key) ?? null : null;
        if (!license) {
          const durationDays = parseInt(body.durationDays, 10) || 0;
          let fresh = generateKey();
          while (data.licenses.some((item: any) => item.key === fresh)) fresh = generateKey();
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
        license.passwordHash = await hashPassword(password);
        if (typeof body.email === "string" && body.email.trim()) license.email = body.email.trim().toLowerCase();
        if (body.plan) license.plan = String(body.plan).slice(0, 32);
        await saveData(env, data);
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
        const license = data.licenses.find((item: any) => item.key === key);
        if (!license) return json(404, { error: "License not found" });
        license.status = "revoked";
        await saveData(env, data);
        return json(200, { revoked: key });
      }

      if (action === "admin_reset_hwid") {
        const key = normalizeKey(body.key);
        const license = data.licenses.find((item: any) => item.key === key);
        if (!license) return json(404, { error: "License not found" });
        license.hwid = "";
        license.boundAt = null;
        await saveData(env, data);
        return json(200, { reset: key });
      }

      if (action === "admin_ban_hwid") {
        const key = normalizeKey(body.key);
        const license = data.licenses.find((item: any) => item.key === key);
        if (!license) return json(404, { error: "License not found" });
        license.hwidBanned = body.banned !== false;
        license.hwidBannedAt = license.hwidBanned ? nowSec() : null;
        await saveData(env, data);
        return json(200, { key, banned: license.hwidBanned });
      }

      if (action === "admin_reset_password") {
        const key = normalizeKey(body.key);
        const license = data.licenses.find((item: any) => item.key === key);
        if (!license) return json(404, { error: "License not found" });
        const password = String(body.password ?? "");
        if (password.length < 6) return json(400, { error: "Password must be at least 6 characters." });
        license.passwordHash = await hashPassword(password);
        await saveData(env, data);
        return json(200, { key, reset: true });
      }

      if (action === "admin_extend") {
        const key = normalizeKey(body.key);
        const license = data.licenses.find((item: any) => item.key === key);
        if (!license) return json(404, { error: "License not found" });
        const days = Number(body.days);
        if (!Number.isFinite(days) || days === 0) return json(400, { error: "days must be a non-zero number." });
        const base = license.expiry && license.expiry > nowSec() ? license.expiry : nowSec();
        license.expiry = Math.max(0, base + Math.round(days * 86400));
        await saveData(env, data);
        return json(200, { key, expiry: license.expiry });
      }

      if (action === "admin_delete_account") {
        const key = normalizeKey(body.key);
        const license = data.licenses.find((item: any) => item.key === key);
        if (!license) return json(404, { error: "License not found" });
        delete license.username;
        delete license.passwordHash;
        await saveData(env, data);
        return json(200, { key, removed: true });
      }

      if (action === "admin_delete") {
        const key = normalizeKey(body.key);
        const before = data.licenses.length;
        data.licenses = data.licenses.filter((item: any) => item.key !== key);
        if (data.licenses.length === before) return json(404, { error: "License not found" });
        await saveData(env, data);
        return json(200, { key, deleted: true });
      }

      if (action === "admin_ban_ip") {
        const ipToBan = String(body.ip || "").trim();
        if (!ipToBan) return json(400, { error: "ip is required" });
        data.blockedIps = Array.isArray(data.blockedIps) ? data.blockedIps : [];
        if (!data.blockedIps.includes(ipToBan)) data.blockedIps.push(ipToBan);
        await saveData(env, data);
        return json(200, { banned: ipToBan, blockedIps: data.blockedIps });
      }

      if (action === "admin_unban_ip") {
        const ipToUnban = String(body.ip || "").trim();
        data.blockedIps = (Array.isArray(data.blockedIps) ? data.blockedIps : []).filter(
          (value: string) => value !== ipToUnban,
        );
        await saveData(env, data);
        return json(200, { unbanned: ipToUnban, blockedIps: data.blockedIps });
      }

      if (action === "admin_list") {
        return json(200, {
          licenses: data.licenses.map((license: any) => {
            const { passwordHash, ...rest } = license;
            return { ...rest, state: licenseState(license) };
          }),
        });
      }

      if (action === "admin_email") {
        const to = String(body.to ?? "").trim();
        const key = normalizeKey(body.key);
        const lookupUser = normalizeUsername(body.username);
        const requestedBuild = String(body.build || "site").toLowerCase();
        const build = ["site", "android", "android-tv", "iphone"].includes(requestedBuild)
          ? requestedBuild
          : "site";
        const license = data.licenses.find(
          (item: any) =>
            (key && item.key === key) ||
            (lookupUser && item.username && normalizeUsername(item.username) === lookupUser),
        );
        if (!to || !license) return json(400, { error: "Email and license are required" });

        const rawUser = String(body.username ?? "").trim();
        const username = license.username || (/^MFX-/i.test(rawUser) ? "" : rawUser);
        const password = String(body.password ?? "");
        const siteUrl = env.BUILD_SITE_URL || "https://maceflix.pages.dev";
        const androidUrl = env.BUILD_ANDROID_URL || "";
        const tvUrl = env.BUILD_ANDROID_TV_URL || androidUrl;
        const expiry = license.expiry ? new Date(license.expiry * 1000).toUTCString() : "Lifetime";
        const platformName =
          build === "android"
            ? "Android"
            : build === "android-tv"
              ? "Android TV"
              : build === "iphone"
                ? "iPhone / iPad"
                : "MaceFlix site";

        const loginLines = username
          ? `Login username: ${username}\n` +
            `Login password: ${password || "(use the password you were given)"}\n`
          : "";
        const install =
          build === "android"
            ? `Install on Android:\n` +
              `1. Open this link on your phone: ${androidUrl || siteUrl}\n` +
              `2. Allow "Install unknown apps" for your browser or file manager.\n` +
              `3. Open the downloaded MaceFlix APK and install it.\n` +
              `4. Open MaceFlix and sign in with the login above (or your license key).\n`
            : build === "android-tv"
              ? `Install on Android TV:\n` +
                `1. Download the APK on a phone or computer: ${tvUrl || androidUrl || siteUrl}\n` +
                `2. Use "Send files to TV" or a USB drive to move it to the TV.\n` +
                `3. Install a file manager on the TV if needed, open the APK and allow unknown sources.\n` +
                `4. Open MaceFlix and sign in with the login above (or your license key).\n`
              : build === "iphone"
                ? `Install on iPhone / iPad (PWA):\n` +
                  `1. Open ${siteUrl} in Safari (not Chrome).\n` +
                  `2. Sign in with the login above.\n` +
                  `3. Tap Share, then "Add to Home Screen".\n` +
                  `4. Open MaceFlix from the new home-screen icon.\n`
                : `Open the site:\n` +
                  `1. Go to ${siteUrl}\n` +
                  `2. Sign in with the login above (or your license key).\n` +
                  `3. Use the same login on the Android app: it is the same account.\n`;

        const text =
          `Your MaceFlix account\n\n` +
          loginLines +
          `License key: ${license.key}\n` +
          `Plan: ${license.plan || "standard"}\n` +
          `Expiry: ${expiry}\n` +
          `Platform: ${platformName}\n\n` +
          install +
          `\nWhat you get:\n` +
          `- Movies, series and anime\n` +
          `- Live TV\n` +
          `- 5 local profiles with My List, history and Continue Watching\n` +
          `- Downloads for offline viewing\n` +
          `- Black and crimson MaceFlix interface\n\n` +
          `Your login works on the site, the Android app and the account tool.\n` +
          `Keep this email private. Support: @HisenOG on Telegram.\n`;

        await sendMail(env, to, `Your MaceFlix ${platformName} login`, text);
        return json(200, { sent: true, build, username: username || null });
      }

      return json(400, { error: "Unknown admin action" });
    }

    return json(400, { error: "Unknown action" });
  } catch (error) {
    return json(500, { error: String((error as Error)?.message ?? error) });
  }
};
