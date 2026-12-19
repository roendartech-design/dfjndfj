import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { netlifyFunctionsDev } from "./scripts/vite-netlify-dev.ts";

export default defineConfig(({ mode }) => {
  // Make every variable from .env (not just VITE_*) available to the
  // Netlify function handlers that run inside the dev middleware.
  const env = loadEnv(mode, process.cwd(), "");
  for (const [key, value] of Object.entries(env)) {
    if (process.env[key] === undefined) process.env[key] = value;
  }

  return {
    plugins: [react(), netlifyFunctionsDev()],
    build: {
      sourcemap: false,
    },
    server: {
      port: 5173,
    },
  };
});
