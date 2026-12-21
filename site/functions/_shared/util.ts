/** Small helpers shared by the Pages Functions. */

export interface Env {
  LICENSES?: KVNamespace;
  SITE_PASSWORD?: string;
  GATE_SECRET?: string;
  ADMIN_PASSWORD?: string;
  TMDB_ACCESS_TOKEN?: string;
  TMDB_API_KEY?: string;
  TINYFN_API_KEY?: string;
  MUX_DATA_KEY?: string;
  SMTP_HOST?: string;
  SMTP_PORT?: string;
  SMTP_USERNAME?: string;
  SMTP_USER?: string;
  SMTP_PASSWORD?: string;
  SMTP_PASS?: string;
  SMTP_FROM?: string;
  SMTP_TLS?: string;
  BUILD_SITE_URL?: string;
  BUILD_ANDROID_URL?: string;
  BUILD_ANDROID_TV_URL?: string;
  MOVIEBOX_API_URL?: string;
  MOVIEBOX_API_TOKEN?: string;
  ELEVENLABS_API_KEY?: string;
  ELEVENLABS_DUBBING_API_KEY?: string;
  DISCORD_WEBHOOK_URL?: string;
  CF_PAGES?: string;
  [key: string]: unknown;
}

export function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });
}

/** Length-independent string compare (best effort in JS). */
export function safeEqual(a: string, b: string): boolean {
  const left = String(a);
  const right = String(b);
  const max = Math.max(left.length, right.length);
  let diff = left.length ^ right.length;
  for (let i = 0; i < max; i += 1) {
    diff |= (left.charCodeAt(i) || 0) ^ (right.charCodeAt(i) || 0);
  }
  return diff === 0;
}

export function clientIp(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ||
    (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() ||
    ""
  );
}

export function isAdmin(request: Request, env: Env): boolean {
  const expected = env.ADMIN_PASSWORD;
  if (!expected) return false;
  const provided = request.headers.get("x-admin-token") ?? "";
  return safeEqual(provided, expected);
}

export function isSecure(request: Request): boolean {
  return new URL(request.url).protocol === "https:";
}
