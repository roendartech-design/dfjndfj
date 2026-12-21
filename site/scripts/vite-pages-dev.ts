import { Readable } from "node:stream";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin, PreviewServer, ViteDevServer } from "vite";
import { onRequest as dubbing } from "../functions/api/dubbing.ts";
import { onRequest as gate } from "../functions/api/gate.ts";
import { onRequest as integrations } from "../functions/api/integrations.ts";
import { onRequest as license } from "../functions/api/license.ts";
import { onRequest as moviebox } from "../functions/api/moviebox/[[path]].ts";
import { onRequest as tmdb } from "../functions/api/tmdb.ts";

type Handler = (context: any) => Promise<Response>;

const ROUTES: { pattern: RegExp; handler: Handler }[] = [
  { pattern: /^\/api\/gate\/?$/, handler: gate },
  { pattern: /^\/api\/license\/?$/, handler: license },
  { pattern: /^\/api\/tmdb\/?$/, handler: tmdb },
  { pattern: /^\/api\/integrations\/?$/, handler: integrations },
  { pattern: /^\/api\/dubbing\/?$/, handler: dubbing },
  { pattern: /^\/api\/moviebox(?:\/(.*))?\/?$/, handler: moviebox },
];

async function toRequest(req: IncomingMessage): Promise<Request> {
  const url = new URL(req.url ?? "/", "http://localhost");
  const chunks: Buffer[] = [];
  if (req.method !== "GET" && req.method !== "HEAD") {
    for await (const chunk of req) chunks.push(chunk as Buffer);
  }
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) value.forEach((item) => headers.append(name, item));
    else if (value !== undefined) headers.set(name, value);
  }
  return new Request(url, {
    method: req.method,
    headers,
    body: chunks.length ? Buffer.concat(chunks) : undefined,
  });
}

async function attachFunctions(server: ViteDevServer | PreviewServer) {
  server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next: (error?: unknown) => void) => {
    const pathname = new URL(req.url ?? "/", "http://localhost").pathname;
    const route = ROUTES.find((entry) => entry.pattern.test(pathname));
    if (!route) return next();

    try {
      const request = await toRequest(req);
      const match = pathname.match(route.pattern);
      const context = {
        request,
        env: { ...process.env },
        params: match?.[1] ? { path: match[1].split("/") } : { path: [] },
        next: async () => new Response("Not found", { status: 404 }),
        waitUntil: () => undefined,
        passThroughOnException: () => undefined,
      };
      const response = await route.handler(context);

      res.statusCode = response.status;
      for (const [name, value] of response.headers) {
        if (name.toLowerCase() !== "set-cookie") res.setHeader(name, value);
      }
      const cookies = response.headers.getSetCookie?.() ?? [];
      if (cookies.length) res.setHeader("set-cookie", cookies);

      if (!response.body || req.method === "HEAD") {
        res.end();
        return;
      }
      Readable.fromWeb(response.body as any).pipe(res);
    } catch (error) {
      next(error);
    }
  });
}

/**
 * Serves the Cloudflare Pages Functions under /api/* during `vite dev` and
 * `vite preview`, with the .env values as bindings. KV falls back to an
 * in-memory store for the dev process.
 */
export function pagesFunctionsDev(): Plugin {
  return {
    name: "maceflix-pages-functions-dev",
    configureServer: attachFunctions,
    configurePreviewServer: attachFunctions,
  };
}
