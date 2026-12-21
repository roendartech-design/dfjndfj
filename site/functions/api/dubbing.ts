import { gateEnabled, verifyGateCookie } from "../_shared/gate.ts";
import { clientIp, json, type Env } from "../_shared/util.ts";

/**
 * ElevenLabs dubbing bridge.
 *
 * POST ?action=start   { source_url, target_lang, source_lang?, name? }
 * GET  ?action=status&id=...
 * GET  ?action=audio&id=...&lang=...
 *
 * The API key stays server-side. Jobs are capped per IP per day so a public
 * deployment cannot burn the workspace's credits.
 */

const API = "https://api.elevenlabs.io/v1";
const DAILY_LIMIT = 2;

async function eleven(env: Env, path: string, init: RequestInit = {}): Promise<Response> {
  const key = env.ELEVENLABS_DUBBING_API_KEY || env.ELEVENLABS_API_KEY;
  if (!key) throw new Error("ElevenLabs is not configured on this deployment.");
  const headers = new Headers(init.headers);
  headers.set("xi-api-key", key);
  return fetch(`${API}${path}`, { ...init, headers });
}

async function quotaKey(request: Request): Promise<string> {
  const day = new Date().toISOString().slice(0, 10);
  const ip = clientIp(request) || "unknown";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${day}:${ip}`));
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `dubquota:${hex.slice(0, 32)}`;
}

async function consumeQuota(env: Env, request: Request): Promise<boolean> {
  if (!env.LICENSES) return true;
  const key = await quotaKey(request);
  const used = Number((await env.LICENSES.get(key)) || 0);
  if (used >= DAILY_LIMIT) return false;
  await env.LICENSES.put(key, String(used + 1), { expirationTtl: 172800 });
  return true;
}

function validId(value: unknown): string {
  const id = String(value ?? "").trim();
  if (!/^[a-zA-Z0-9_-]{1,120}$/.test(id)) throw new Error("Invalid dubbing id.");
  return id;
}

function validLang(value: unknown): string {
  const lang = String(value ?? "").trim();
  if (!/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(lang)) throw new Error("Invalid language code.");
  return lang;
}

export const onRequest = async (context: { request: Request; env: Env }): Promise<Response> => {
  const { request, env } = context;

  if (gateEnabled(env) && !(await verifyGateCookie(env, request.headers.get("cookie")))) {
    return json(401, { error: "Locked" });
  }

  const url = new URL(request.url);
  const action = url.searchParams.get("action") ?? "";

  try {
    if (action === "start") {
      if (request.method !== "POST") return json(405, { error: "Method not allowed" });
      if (!(await consumeQuota(env, request))) {
        return json(429, { error: `Daily dubbing limit reached (${DAILY_LIMIT}). Try again tomorrow.` });
      }

      let body: any;
      try {
        body = await request.json();
      } catch {
        return json(400, { error: "Invalid JSON body" });
      }

      let source: URL;
      try {
        source = new URL(String(body?.source_url ?? "").trim());
      } catch {
        return json(400, { error: "Enter a valid media URL." });
      }
      if (source.protocol !== "http:" && source.protocol !== "https:") {
        return json(400, { error: "The media URL must use http or https." });
      }
      const target = validLang(body?.target_lang);
      const sourceLang = body?.source_lang ? validLang(body.source_lang) : "";
      const name = String(body?.name ?? "MaceFlix dub").trim().slice(0, 80) || "MaceFlix dub";

      const form = new FormData();
      form.set("source_url", source.toString());
      form.set("target_lang", target);
      form.set("name", name);
      form.set("num_speakers", "0");
      // The free ElevenLabs tier only accepts watermarked dubs.
      form.set("watermark", "true");
      if (sourceLang) form.set("source_lang", sourceLang);

      const upstream = await eleven(env, "/dubbing", { method: "POST", body: form });
      const text = await upstream.text();
      return new Response(text, {
        status: upstream.status,
        headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
      });
    }

    if (action === "status") {
      const id = validId(url.searchParams.get("id"));
      const upstream = await eleven(env, `/dubbing/${encodeURIComponent(id)}`);
      const text = await upstream.text();
      return new Response(text, {
        status: upstream.status,
        headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
      });
    }

    if (action === "audio") {
      const id = validId(url.searchParams.get("id"));
      const lang = validLang(url.searchParams.get("lang"));
      const upstream = await eleven(env, `/dubbing/${encodeURIComponent(id)}/audio/${encodeURIComponent(lang)}`);
      if (!upstream.ok) {
        const text = await upstream.text();
        return json(upstream.status, { error: text.slice(0, 300) || "Could not load the dubbed audio." });
      }
      const headers = new Headers();
      headers.set("content-type", upstream.headers.get("content-type") || "audio/mpeg");
      const length = upstream.headers.get("content-length");
      if (length) headers.set("content-length", length);
      headers.set("cache-control", "private, no-store");
      return new Response(upstream.body, { status: 200, headers });
    }

    return json(404, { error: "Unknown dubbing action" });
  } catch (error) {
    const message = String((error as Error)?.message ?? error);
    const missing = /not configured/i.test(message);
    return json(missing ? 503 : 502, { error: message });
  }
};
