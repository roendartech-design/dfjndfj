// Cloudflare Pages serves 404.html for unknown paths. A copy of the SPA shell
// keeps deep links like /title/movie/550 working without a redirect loop.
import { copyFile } from "node:fs/promises";

await copyFile(new URL("../dist/index.html", import.meta.url), new URL("../dist/404.html", import.meta.url));
