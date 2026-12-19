import { gateEnabled, verifyGateCookie } from "../shared/gate.mjs";

/**
 * Optional third-party integrations. All keys stay server-side.
 *
 * GET  ?action=status         -> which integrations are configured
 * POST ?action=detect-device  -> TinyFn device detection, only with consent
 */

function json(status, data) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export default async function handler(req) {
  if (gateEnabled() && !(await verifyGateCookie(req.headers.get("cookie")))) {
    return json(401, { error: "Locked" });
  }

  const url = new URL(req.url);
  const action = url.searchParams.get("action");

  if (action === "status") {
    return json(200, {
      tinyfn: Boolean(process.env.TINYFN_API_KEY),
      mux: Boolean(process.env.MUX_DATA_KEY),
    });
  }

  if (action === "detect-device") {
    if (req.method !== "POST") return json(405, { error: "Method not allowed" });

    let consent = false;
    try {
      const body = await req.json();
      consent = body?.consent === true;
    } catch {
      return json(400, { error: "Invalid request" });
    }
    if (!consent) return json(403, { error: "Consent is required for device detection." });

    const key = process.env.TINYFN_API_KEY;
    if (!key) return json(200, { configured: false, device: null });

    const userAgent = (req.headers.get("user-agent") ?? "").slice(0, 512);
    let upstream;
    try {
      upstream = await fetch("https://api.tinyfn.io/v1/detect/device", {
        method: "POST",
        headers: { "X-API-Key": key, "content-type": "application/json" },
        body: JSON.stringify({ user_agent: userAgent }),
      });
    } catch {
      return json(502, { configured: true, error: "Could not reach the device service." });
    }

    const data = await upstream.json().catch(() => null);
    if (!upstream.ok) return json(502, { configured: true, device: null, error: "Device detection failed." });
    return json(200, { configured: true, device: data });
  }

  return json(404, { error: "Unknown action" });
}
