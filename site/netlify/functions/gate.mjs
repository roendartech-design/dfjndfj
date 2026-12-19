import {
  createGateCookie,
  gateEnabled,
  safeEqual,
  verifyGateCookie,
} from "../shared/gate.mjs";

/**
 * Optional password gate.
 *
 * GET  ?action=status  -> { enabled, unlocked }
 * POST ?action=login   -> { ok } and sets a signed HttpOnly cookie
 *
 * Enabled only when SITE_PASSWORD is set in the environment. The password is
 * never shipped to the browser.
 */

function json(status, data, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });
}

export default async function handler(req) {
  const url = new URL(req.url);
  const action = url.searchParams.get("action") ?? "status";

  if (action === "status") {
    const enabled = gateEnabled();
    return json(200, {
      enabled,
      unlocked: enabled ? await verifyGateCookie(req.headers.get("cookie")) : true,
    });
  }

  if (action === "login") {
    if (req.method !== "POST") return json(405, { error: "Method not allowed" });
    if (!gateEnabled()) return json(200, { ok: true });

    let password = "";
    try {
      const body = await req.json();
      password = typeof body?.password === "string" ? body.password : "";
    } catch {
      return json(400, { error: "Invalid request" });
    }

    // Slow down brute-force attempts a little.
    await new Promise((resolve) => setTimeout(resolve, 400));

    if (safeEqual(password, process.env.SITE_PASSWORD ?? "")) {
      return json(200, { ok: true }, { "set-cookie": await createGateCookie() });
    }
    return json(401, { ok: false, error: "Wrong password" });
  }

  return json(404, { error: "Unknown action" });
}
