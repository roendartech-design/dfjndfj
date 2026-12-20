import { createGateCookie, gateEnabled, verifyGateCookie } from "../_shared/gate.ts";
import { json, safeEqual, type Env } from "../_shared/util.ts";

/**
 * Optional password gate.
 *
 * GET  ?action=status  -> { enabled, unlocked }
 * POST ?action=login   -> { ok } and sets a signed HttpOnly cookie
 *
 * Enabled only when SITE_PASSWORD is set in the environment. The password is
 * never shipped to the browser.
 */
export const onRequest = async (context: { request: Request; env: Env }): Promise<Response> => {
  const { request, env } = context;
  const url = new URL(request.url);
  const action = url.searchParams.get("action") ?? "status";

  if (action === "status") {
    const enabled = gateEnabled(env);
    return json(200, {
      enabled,
      unlocked: enabled ? await verifyGateCookie(env, request.headers.get("cookie")) : true,
    });
  }

  if (action === "login") {
    if (request.method !== "POST") return json(405, { error: "Method not allowed" });
    if (!gateEnabled(env)) return json(200, { ok: true });

    let password = "";
    try {
      const body = (await request.json()) as { password?: unknown };
      password = typeof body?.password === "string" ? body.password : "";
    } catch {
      return json(400, { error: "Invalid request" });
    }

    // Slow down brute-force attempts a little.
    await new Promise((resolve) => setTimeout(resolve, 400));

    if (safeEqual(password, env.SITE_PASSWORD ?? "")) {
      return json(200, { ok: true }, { "set-cookie": await createGateCookie(env, request) });
    }
    return json(401, { ok: false, error: "Wrong password" });
  }

  return json(404, { error: "Unknown action" });
};
