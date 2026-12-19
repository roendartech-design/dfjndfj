import type { Plugin, PreviewServer, ViteDevServer } from "vite";

type FunctionHandler = (req: Request) => Promise<Response>;

const FUNCTIONS: Record<string, () => Promise<{ default: FunctionHandler }>> = {
  tmdb: () => import("../netlify/functions/tmdb.mjs"),
  gate: () => import("../netlify/functions/gate.mjs"),
  license: () => import("../netlify/functions/license.mjs"),
};

function attachFunctions(server: ViteDevServer | PreviewServer) {
  server.middlewares.use(async (req, res, next) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const match = url.pathname.match(/^\/\.netlify\/functions\/([a-z0-9-]+)\/?$/);
    if (!match) return next();
    const loader = FUNCTIONS[match[1] ?? ""];
    if (!loader) return next();

    try {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const body = chunks.length ? Buffer.concat(chunks) : undefined;

      const request = new Request(url, {
        method: req.method,
        headers: req.headers as Record<string, string>,
        body: req.method === "GET" || req.method === "HEAD" ? undefined : body,
      });

      const { default: handler } = await loader();
      const response = await handler(request);

      res.statusCode = response.status;
      response.headers.forEach((value, key) => res.setHeader(key, value));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      next(error);
    }
  });
}

/**
 * Serves netlify/functions/* during `vite dev` and `vite preview` so the app can
 * be developed and verified end-to-end without `netlify dev`. In production
 * Netlify routes the same URL path to the real functions.
 */
export function netlifyFunctionsDev(): Plugin {
  return {
    name: "maceflix-netlify-functions-dev",
    configureServer: attachFunctions,
    configurePreviewServer: attachFunctions,
  };
}
