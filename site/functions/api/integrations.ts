import { gateEnabled, verifyGateCookie } from "../_shared/gate.ts";
import { json, type Env } from "../_shared/util.ts";

/**
 * Optional third-party integrations. All keys stay server-side.
 *
 * GET  ?action=status         -> which integrations are configured
 * POST ?action=detect-device  -> TinyFn device detection, only with consent
 */
export const onRequest = async (context: { request: Request; env: Env }): Promise<Response> => {
  const { request, env } = context;

  if (gateEnabled(env) && !(await verifyGateCookie(env, request.headers.get("cookie")))) {
    return json(401, { error: "Locked" });
  }

  const url = new URL(request.url);
  const action = url.searchParams.get("action");

  if (action === "status") {
    return json(200, {
      tinyfn: Boolean(env.TINYFN_API_KEY),
      mux: Boolean(env.MUX_DATA_KEY),
    });
  }

  if (action === "detect-device") {
    if (request.method !== "POST") return json(405, { error: "Method not allowed" });

    let consent = false;
    try {
      const body = (await request.json()) as { consent?: unknown };
      consent = body?.consent === true;
    } catch {
      return json(400, { error: "Invalid request" });
    }
    if (!consent) return json(403, { error: "Consent is required for device detection." });

    const key = env.TINYFN_API_KEY;
    if (!key) return json(200, { configured: false, device: null });

    const userAgent = (request.headers.get("user-agent") ?? "").slice(0, 512);
    let upstream: Response;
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
};
