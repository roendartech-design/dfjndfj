import { gateEnabled, verifyGateCookie } from "../../_shared/gate.ts";
import { json, type Env } from "../../_shared/util.ts";

/**
 * Moviebox provider bridge.
 *
 * The self-hosted Moviebox-API is a FastAPI service. This Pages Function is
 * the only thing the browser talks to, so the API host/token stay server-side
 * and the video bytes are same-origin (Range requests included).
 *
 * Routes:
 *   GET /api/moviebox/status
 *   GET /api/moviebox/resolve?tmdb=550&type=movie[&season=1&episode=1]
 *   GET /api/moviebox/player?tmdb=550&type=movie[&season=1&episode=1]
 *   GET /api/moviebox/proxy?subject_id=...&detail_path=...&se=0&ep=0&res=best
 */

const TMDB_BASE = "https://api.themoviedb.org/3";
const DEFAULT_TIMEOUT_MS = 25_000;

async function baseUrl(env: Env): Promise<string> {
  let raw = String(env.MOVIEBOX_API_URL ?? "").trim();
  // A rotating tunnel URL can be published in KV without a redeploy.
  if (!raw && env.LICENSES) raw = String((await env.LICENSES.get("moviebox_url")) ?? "").trim();
  raw = raw.replace(/\/+$/, "");
  if (!raw) throw new Error("Moviebox API is not configured on this deployment.");
  const parsed = new URL(raw);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Moviebox API URL must use http or https.");
  }
  return raw;
}

async function upstreamFetch(env: Env, path: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
  try {
    const headers = new Headers(init.headers);
    if (env.MOVIEBOX_API_TOKEN) headers.set("authorization", `Bearer ${env.MOVIEBOX_API_TOKEN}`);
    const base = await baseUrl(env);
    return await fetch(`${base}${path}`, { ...init, headers, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function upstreamJson(env: Env, path: string): Promise<any> {
  const response = await upstreamFetch(env, path, { headers: { accept: "application/json" } });
  const text = await response.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    throw new Error(data?.detail || data?.error || `Moviebox API returned HTTP ${response.status}.`);
  }
  if (data === null) throw new Error("Moviebox API returned an invalid response.");
  return data;
}

function normalizeTitle(value: unknown): string {
  return String(value ?? "")
    .toLowerCase()
    .replace(/\[[^\]]*]/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function scoreTitle(candidate: unknown, wanted: string): number {
  const left = normalizeTitle(candidate);
  const right = normalizeTitle(wanted);
  if (!left || !right) return 0;
  if (left === right) return 100;
  if (left.startsWith(right) || right.startsWith(left)) return 80;
  if (left.includes(right) || right.includes(left)) return 60;
  const leftWords = new Set(left.split(" ").filter(Boolean));
  const rightWords = right.split(" ").filter(Boolean);
  if (!rightWords.length) return 0;
  const overlap = rightWords.filter((word) => leftWords.has(word)).length;
  return Math.round((overlap / rightWords.length) * 40);
}

async function lookupTmdb(env: Env, type: string, id: string): Promise<{ title: string; year: string } | null> {
  const token = env.TMDB_ACCESS_TOKEN;
  const apiKey = env.TMDB_API_KEY;
  if (!token && !apiKey) return null;
  const target = new URL(`${TMDB_BASE}/${type === "tv" ? "tv" : "movie"}/${encodeURIComponent(id)}`);
  target.searchParams.set("language", "en-US");
  if (!token && apiKey) target.searchParams.set("api_key", apiKey);
  try {
    const response = await fetch(target, {
      headers: token
        ? { Authorization: `Bearer ${token}`, accept: "application/json" }
        : { accept: "application/json" },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as any;
    return {
      title: String(data.title || data.name || ""),
      year: String(data.release_date || data.first_air_date || "").slice(0, 4),
    };
  } catch {
    return null;
  }
}

interface Resolved {
  title: string;
  year: string;
  slug: string;
  subjectId: string;
  season: number;
  episode: number;
  stream: any;
}

async function resolveTitle(env: Env, url: URL): Promise<Resolved> {
  const type = url.searchParams.get("type") === "tv" ? "tv" : "movie";
  const tmdbId = String(url.searchParams.get("tmdb") ?? "").replace(/\D/g, "").slice(0, 12);
  const season = type === "tv" ? Math.max(1, parseInt(url.searchParams.get("season") ?? "1", 10) || 1) : 0;
  const episode = type === "tv" ? Math.max(1, parseInt(url.searchParams.get("episode") ?? "1", 10) || 1) : 0;

  let title = String(url.searchParams.get("title") ?? "").trim();
  let year = String(url.searchParams.get("year") ?? "").trim();
  if (tmdbId) {
    const tmdb = await lookupTmdb(env, type, tmdbId);
    if (tmdb?.title) {
      title = tmdb.title;
      year = tmdb.year || year;
    }
  }
  if (!title) throw new Error("A title or TMDB id is required.");

  const queries = [title];
  // Upstream relevance sometimes buries the exact film behind a music video
  // or a sequel. A year-qualified query usually surfaces the right one.
  if (year) queries.push(`${title} ${year}`);
  const seenSlugs = new Set<string>();
  const items: any[] = [];
  for (const query of queries) {
    const search = await upstreamJson(env, `/search?q=${encodeURIComponent(query)}`);
    for (const item of Array.isArray(search?.items) ? search.items : []) {
      const slug = String(item?.slug ?? "");
      if (!slug || seenSlugs.has(slug)) continue;
      seenSlugs.add(slug);
      items.push(item);
    }
  }
  if (!items.length) throw new Error(`No Moviebox match for "${title}".`);

  const ranked = items
    .map((item) => ({ item, score: scoreTitle(item?.name, title) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      // On a tie, the shorter title is usually the exact film, not a sequel.
      return normalizeTitle(a.item?.name).length - normalizeTitle(b.item?.name).length;
    })
    .slice(0, 5);

  let chosen: any = null;
  let detail: any = null;
  for (const entry of ranked) {
    const slug = String(entry.item?.slug ?? "");
    if (!slug) continue;
    try {
      const candidate = await upstreamJson(env, `/detail/${encodeURIComponent(slug)}`);
      const subject = candidate?.data?.subject ?? {};
      const candidateTitle = String(subject.title || entry.item?.name || "");
      const candidateYear = String(subject.releaseDate ?? "").slice(0, 4);
      const lengthPenalty = Math.min(
        20,
        Math.abs(normalizeTitle(candidateTitle).length - normalizeTitle(title).length),
      );
      const yearBonus = year && candidateYear && year === candidateYear ? 40 : 0;
      const yearPenalty = year && candidateYear && year !== candidateYear ? 60 : 0;
      const total = entry.score + (subject.title ? 10 : 0) + yearBonus - yearPenalty - lengthPenalty;
      if (!chosen || total > chosen.score) {
        chosen = { item: entry.item, score: total, titleScore: entry.score, year: candidateYear };
        detail = candidate;
      }
    } catch {
      /* try the next match */
    }
  }

  if (!chosen) throw new Error(`No playable Moviebox match for "${title}".`);
  if (year && chosen.year && year !== chosen.year && chosen.titleScore < 100) {
    throw new Error(`No Moviebox match for "${title}" (${year}); closest was ${chosen.year}.`);
  }
  const subject = detail?.data?.subject ?? {};
  const slug = String(subject.detailPath || chosen.item?.slug || "");
  const subjectId = String(subject.subjectId || chosen.item?.subject_id || "");
  if (!slug || !subjectId) throw new Error("Moviebox returned an incomplete title record.");

  const stream = await upstreamJson(
    env,
    `/api/stream/${encodeURIComponent(subjectId)}?detail_path=${encodeURIComponent(slug)}&se=${season}&ep=${episode}`,
  );

  return {
    title: String(subject.title || chosen.item?.name || title),
    year: String(subject.releaseDate ?? "").slice(0, 4) || year,
    slug,
    subjectId,
    season,
    episode,
    stream,
  };
}

function proxyQuery(resolved: Resolved, res = "best"): string {
  return new URLSearchParams({
    subject_id: resolved.subjectId,
    detail_path: resolved.slug,
    se: String(resolved.season),
    ep: String(resolved.episode),
    res,
  }).toString();
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function playerErrorHtml(message: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>MaceFlix - Moviebox</title>
<style>
  :root { color-scheme: dark; }
  html,body { height:100%; margin:0; background:#050507; color:#f7f7f8; font-family:system-ui,-apple-system,"Segoe UI",sans-serif; }
  body { display:flex; align-items:center; justify-content:center; padding:24px; }
  .card { max-width:520px; padding:26px; text-align:center; background:#111114; border:1px solid #2a2a31; border-radius:16px; }
  .brand { font-weight:900; letter-spacing:.04em; margin-bottom:12px; }
  .brand span { color:#e50914; }
  h1 { margin:0 0 8px; font-size:18px; }
  p { margin:0; color:#a4a4ad; font-size:13px; line-height:1.6; }
</style></head>
<body><div class="card"><div class="brand">MACE<span>FLIX</span></div><h1>Moviebox is unavailable</h1><p>${escapeHtml(message)}</p></div></body></html>`;
}

function bestSource(stream: any): string | null {
  const sources: any[] = Array.isArray(stream?.sources) ? stream.sources : [];
  if (!sources.length) return null;
  const score = (source: any) => parseInt(String(source?.resolution ?? "").replace(/\D/g, ""), 10) || 0;
  return String([...sources].sort((a, b) => score(b) - score(a))[0]?.url ?? "") || null;
}

function playerHtml(resolved: Resolved): string {
  const direct = bestSource(resolved.stream);
  const hasSource = Boolean(direct);
  const proxy = `/api/moviebox/proxy?${proxyQuery(resolved)}`;
  const subtitle =
    resolved.season > 0 ? `Season ${resolved.season} · Episode ${resolved.episode}` : "Movie";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<title>${escapeHtml(resolved.title)} - MaceFlix</title>
<style>
  :root { color-scheme: dark; --bg:#050507; --panel:#111114; --line:#2a2a31; --red:#e50914; --text:#f7f7f8; --muted:#a4a4ad; }
  * { box-sizing:border-box; }
  html,body { margin:0; min-height:100%; background:var(--bg); color:var(--text); font-family:system-ui,-apple-system,"Segoe UI",sans-serif; }
  body { display:flex; flex-direction:column; }
  header { display:flex; align-items:center; gap:12px; padding:12px 16px; background:linear-gradient(180deg,#0a0a0d,transparent); }
  .brand { font-weight:900; letter-spacing:.04em; }
  .brand span { color:var(--red); }
  .meta { color:var(--muted); font-size:12px; }
  main { flex:1; display:flex; align-items:center; justify-content:center; padding:0 12px 18px; }
  video { width:100%; max-width:1280px; max-height:calc(100vh - 90px); background:#000; border:1px solid var(--line); border-radius:14px; }
  .empty { max-width:520px; padding:26px; text-align:center; background:var(--panel); border:1px solid var(--line); border-radius:16px; }
  .empty h1 { margin:0 0 8px; font-size:18px; }
  .empty p { margin:0; color:var(--muted); font-size:13px; line-height:1.6; }
</style>
</head>
<body>
<header>
  <div class="brand">MACE<span>FLIX</span></div>
  <div class="meta">${escapeHtml(subtitle)} · ${escapeHtml(resolved.year || "")}</div>
</header>
<main>
${
  hasSource
    ? `<video id="mf-video" controls autoplay playsinline preload="metadata" referrerpolicy="no-referrer" src="${escapeHtml(
        direct,
      )}"></video>
<script>
(function () {
  var video = document.getElementById("mf-video");
  var proxy = ${JSON.stringify(proxy)};
  var triedProxy = false;
  video.addEventListener("error", function () {
    if (triedProxy) return;
    triedProxy = true;
    video.src = proxy;
    video.load();
    video.play().catch(function () {});
  });
})();
</script>`
    : `<div class="empty"><h1>No stream found</h1><p>Moviebox matched “${escapeHtml(
        resolved.title,
      )}” but returned no playable source for this episode. Try another server or episode.</p></div>`
}
</main>
</body>
</html>`;
}

async function proxyStream(env: Env, request: Request, url: URL): Promise<Response> {
  const subjectId = String(url.searchParams.get("subject_id") ?? "").replace(/[^0-9a-zA-Z_-]/g, "").slice(0, 80);
  const detailPath = String(url.searchParams.get("detail_path") ?? "").slice(0, 200);
  const se = Math.max(0, parseInt(url.searchParams.get("se") ?? "0", 10) || 0);
  const ep = Math.max(0, parseInt(url.searchParams.get("ep") ?? "0", 10) || 0);
  const res = String(url.searchParams.get("res") ?? "best").replace(/[^0-9a-zA-Z]/g, "").slice(0, 16) || "best";
  if (!subjectId || !detailPath) return json(400, { error: "subject_id and detail_path are required" });

  const target =
    `/api/stream/${encodeURIComponent(subjectId)}/proxy?` +
    new URLSearchParams({ detail_path: detailPath, se: String(se), ep: String(ep), res }).toString();

  const headers = new Headers();
  const range = request.headers.get("range");
  if (range) headers.set("range", range.slice(0, 200));

  const upstream = await upstreamFetch(env, target, { headers });
  const outHeaders = new Headers();
  for (const name of [
    "content-type",
    "content-length",
    "accept-ranges",
    "content-range",
    "etag",
    "last-modified",
  ]) {
    const value = upstream.headers.get(name);
    if (value) outHeaders.set(name, value);
  }
  outHeaders.set("cache-control", "private, max-age=0");
  return new Response(upstream.body, { status: upstream.status, headers: outHeaders });
}

export const onRequest = async (context: {
  request: Request;
  env: Env;
  params: Record<string, string | string[]>;
}): Promise<Response> => {
  const { request, env } = context;
  const url = new URL(request.url);
  const action = url.pathname.replace(/^\/api\/moviebox\/?/, "").replace(/\/+$/, "") || "status";

  if (action === "status") {
    let raw = String(env.MOVIEBOX_API_URL ?? "").trim();
    if (!raw && env.LICENSES) raw = String((await env.LICENSES.get("moviebox_url")) ?? "").trim();
    let host: string | null = null;
    try {
      host = raw ? new URL(raw).host : null;
    } catch {
      host = null;
    }
    return json(200, { configured: Boolean(raw), host });
  }

  if (gateEnabled(env) && !(await verifyGateCookie(env, request.headers.get("cookie")))) {
    return json(401, { error: "Locked" });
  }

  try {
    if (action === "resolve") {
      const resolved = await resolveTitle(env, url);
      return json(200, {
        title: resolved.title,
        year: resolved.year,
        slug: resolved.slug,
        subjectId: resolved.subjectId,
        season: resolved.season,
        episode: resolved.episode,
        sources: resolved.stream?.sources ?? [],
        proxy: `/api/moviebox/proxy?${proxyQuery(resolved)}`,
      });
    }

    if (action === "player") {
      const resolved = await resolveTitle(env, url);
      return new Response(playerHtml(resolved), {
        status: 200,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "private, no-store",
          "content-security-policy":
            "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; media-src 'self' https:; img-src 'self' data:; base-uri 'none'; frame-ancestors 'self'",
        },
      });
    }

    if (action === "proxy") {
      return await proxyStream(env, request, url);
    }

    return json(404, { error: "Unknown Moviebox action" });
  } catch (error) {
    const message = String((error as Error)?.message ?? error);
    const missing = /not configured/i.test(message);
    if (action === "player") {
      // The iframe renders this page, so return 200 with the explanation
      // instead of a 5xx that only shows up as a failed resource in devtools.
      return new Response(playerErrorHtml(message), {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
      });
    }
    return json(missing ? 503 : 502, { error: message });
  }
};
