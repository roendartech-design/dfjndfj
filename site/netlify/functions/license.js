// MaceFlix license API - Netlify function
// Storage: Netlify Blobs (no external database needed)
// Env vars: ADMIN_PASSWORD (default MACEONTOP), SMTP_USER, SMTP_PASS, BUILD_SITE_URL, BUILD_ANDROID_URL, BUILD_ANDROID_TV_URL
// Dependencies: @netlify/blobs, nodemailer

const crypto = require("crypto");
const { getStore } = require("@netlify/blobs");

const STORE_NAME = "maceflix-licenses";
const DATA_KEY = "licenses";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "MACEONTOP";

function json(status, body) {
  return {
    statusCode: status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    body: JSON.stringify(body)
  };
}

function sha256(text) {
  return crypto.createHash("sha256").update(String(text)).digest("hex");
}

function isAdmin(event) {
  const header = event.headers["x-admin-token"] || event.headers["X-Admin-Token"] || "";
  return header && sha256(header) === sha256(ADMIN_PASSWORD);
}

async function loadData(store) {
  const data = await store.get(DATA_KEY, { type: "json" });
  return data || { licenses: [] };
}

async function saveData(store, data) {
  await store.setJSON(DATA_KEY, data);
}

function nowSec() {
  return Math.floor(Date.now() / 1000);
}

function generateKey() {
  const part = () => crypto.randomBytes(3).toString("hex").toUpperCase();
  return `MFX-${part()}-${part()}-${part()}-${part()}`;
}

function licenseState(license) {
  if (!license) return "invalid";
  if (license.status === "revoked") return "revoked";
  if (license.expiry && license.expiry > 0 && license.expiry < nowSec()) return "expired";
  if (license.hwid) return "used";
  return "active";
}

async function sendMail(to, subject, text) {
  const nodemailer = require("nodemailer");
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!user || !pass) throw new Error("SMTP not configured");
  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 587,
    secure: false,
    auth: { user, pass }
  });
  await transporter.sendMail({ from: user, to, subject, text });
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST" && event.httpMethod !== "GET") {
    return json(405, { error: "Method not allowed" });
  }

  let body = {};
  try {
    body = event.body ? JSON.parse(event.body) : {};
  } catch (_) {
    return json(400, { error: "Invalid JSON body" });
  }
  const action = body.action || event.queryStringParameters?.action || "";
  const store = getStore({ name: STORE_NAME, consistency: "strong" });

  try {
    // ── Device validation (APK + site) ──────────────────────────────────────
    if (action === "validate") {
      const key = String(body.key || "").trim().toUpperCase();
      const hwid = String(body.hwid || "").trim();
      if (!key || !hwid) return json(400, { valid: false, message: "Missing key or device id" });

      const data = await loadData(store);
      const license = data.licenses.find((l) => l.key === key);
      const state = licenseState(license);
      if (state === "invalid") return json(200, { valid: false, message: "Invalid license key" });
      if (state === "revoked") return json(200, { valid: false, message: "This license was revoked" });
      if (state === "expired") return json(200, { valid: false, message: "This license has expired" });

      if (license.hwid && license.hwid !== hwid) {
        return json(200, { valid: false, message: "HWID doesn't match. Ask the owner for a HWID reset." });
      }
      if (!license.hwid) {
        license.hwid = hwid;
        license.boundAt = nowSec();
        await saveData(store, data);
      }
      return json(200, {
        valid: true,
        plan: license.plan || "standard",
        expiry: license.expiry || 0,
        message: "OK"
      });
    }

    // ── Admin endpoints ────────────────────────────────────────────────────
    if (action.startsWith("admin_")) {
      if (!isAdmin(event)) return json(401, { error: "Unauthorized" });

      const data = await loadData(store);

      if (action === "admin_create") {
        const amount = Math.max(1, Math.min(100, parseInt(body.amount, 10) || 1));
        const plan = String(body.plan || "standard").slice(0, 32);
        const durationDays = parseInt(body.durationDays, 10) || 0; // 0 = lifetime
        const expiry = durationDays > 0 ? nowSec() + durationDays * 86400 : 0;
        const created = [];
        for (let i = 0; i < amount; i++) {
          let key = generateKey();
          while (data.licenses.some((l) => l.key === key)) key = generateKey();
          const license = {
            key,
            plan,
            expiry,
            hwid: "",
            status: "active",
            createdAt: nowSec()
          };
          data.licenses.push(license);
          created.push(license);
        }
        await saveData(store, data);
        return json(200, { created });
      }

      if (action === "admin_revoke") {
        const key = String(body.key || "").trim().toUpperCase();
        const license = data.licenses.find((l) => l.key === key);
        if (!license) return json(404, { error: "License not found" });
        license.status = "revoked";
        await saveData(store, data);
        return json(200, { revoked: key });
      }

      if (action === "admin_reset_hwid") {
        const key = String(body.key || "").trim().toUpperCase();
        const license = data.licenses.find((l) => l.key === key);
        if (!license) return json(404, { error: "License not found" });
        license.hwid = "";
        await saveData(store, data);
        return json(200, { reset: key });
      }

      if (action === "admin_list") {
        return json(200, {
          licenses: data.licenses.map((l) => ({ ...l, state: licenseState(l) }))
        });
      }

      if (action === "admin_email") {
        const to = String(body.to || "").trim();
        const key = String(body.key || "").trim().toUpperCase();
        const build = String(body.build || "site");
        const license = data.licenses.find((l) => l.key === key);
        if (!to || !license) return json(400, { error: "Email and license are required" });
        const links = {
          site: process.env.BUILD_SITE_URL || "",
          android: process.env.BUILD_ANDROID_URL || "",
          "android-tv": process.env.BUILD_ANDROID_TV_URL || ""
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
  } catch (err) {
    return json(500, { error: String(err && err.message ? err.message : err) });
  }
};
