import { gateEnabled, verifyGateCookie } from "../_shared/gate.ts";
import { json, type Env } from "../_shared/util.ts";

/**
 * Server-side TMDB proxy.
 *
 * The browser never sees TMDB credentials: they live in Pages secrets
 * (TMDB_ACCESS_TOKEN or TMDB_API_KEY). Only known endpoints and query
 * parameters are forwarded, which keeps this from becoming an open proxy.
 */

const TMDB_BASE = "https://api.themoviedb.org/3";

const ALLOWED_PATHS = [
  /^\/search\/(movie|tv|multi)$/,
  /^\/trending\/all\/day$/,
  /^\/trending\/movie\/day$/,
  /^\/trending\/tv\/day$/,
  /^\/movie\/(popular|top_rated|now_playing)$/,
  /^\/tv\/(popular|airing_today)$/,
  /^\/discover\/(movie|tv)$/,
  /^\/genre\/(movie|tv)\/list$/,
  /^\/movie\/\d+$/,
  /^\/tv\/\d+$/,
  /^\/movie\/\d+\/(credits|similar|recommendations|videos)$/,
  /^\/tv\/\d+\/(credits|similar|recommendations|videos)$/,
  /^\/tv\/\d+\/season\/\d+$/,
];

const ALLOWED_PARAMS = new Set([
  "page",
  "query",
  "language",
  "region",
  "year",
  "primary_release_year",
  "first_air_date_year",
  "with_genres",
  "without_genres",
  "with_original_language",
  "with_origin_country",
  "sort_by",
  "include_adult",
  "vote_count.gte",
  "vote_average.gte",
  "append_to_response",
]);

export const onRequest = async (context: { request: Request; env: Env }): Promise<Response> => {
  const { request, env } = context;
  if (request.method !== "GET") return json(405, { error: "Method not allowed" });

  if (gateEnabled(env) && !(await verifyGateCookie(env, request.headers.get("cookie")))) {
    return json(401, { error: "Locked" });
  }

  const url = new URL(request.url);
  const path = url.searchParams.get("path") ?? "";

  if (!ALLOWED_PATHS.some((pattern) => pattern.test(path))) {
    return json(400, { error: "Unsupported TMDB path" });
  }

  const token = env.TMDB_ACCESS_TOKEN;
  const apiKey = env.TMDB_API_KEY;
  if (!token && !apiKey) {
    return json(503, { error: "The movie catalogue is not configured on this deployment." });
  }

  const target = new URL(TMDB_BASE + path);
  for (const [key, value] of url.searchParams) {
    if (key === "path") continue;
    if (!ALLOWED_PARAMS.has(key)) continue;
    if (value.length > 200) return json(400, { error: "Parameter too long" });
    target.searchParams.set(key, value);
  }
  if (!target.searchParams.has("language")) target.searchParams.set("language", "en-US");
  if (!token && apiKey) target.searchParams.set("api_key", apiKey);

  let upstream: Response;
  try {
    upstream = await fetch(target, {
      headers: token
        ? { Authorization: `Bearer ${token}`, accept: "application/json" }
        : { accept: "application/json" },
    });
  } catch {
    return json(502, { error: "Could not reach the movie catalogue." });
  }

  const body = await upstream.text();
  return new Response(body, {
    status: upstream.status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control":
        upstream.ok && !gateEnabled(env) ? "public, max-age=300, s-maxage=900" : "private, no-store",
    },
  });
};
