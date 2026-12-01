import { reactRouter } from "@react-router/dev/vite";
import { defineConfig, type UserConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

// `shopify app dev` doesn't pass .env to the app process when a named config
// (shopify.app.<name>.toml) is active, so the data-source keys (SERPER_API_KEY,
// NEWSDATA_API_KEY, DATABASE_URL) arrived empty. Load .env here: this file only
// runs for `react-router dev` and builds; production reads its secrets from Fly.
// Non-empty values from .env win, so editing .env and restarting always takes effect.
const envFile = fileURLToPath(new URL("./.env", import.meta.url));
if (existsSync(envFile)) {
  for (const [key, value] of Object.entries(parseEnv(readFileSync(envFile, "utf8")))) {
    if (value) process.env[key] = value;
  }
}

// Related: https://github.com/remix-run/remix/issues/2835#issuecomment-1144102176
// Replace the HOST env var with SHOPIFY_APP_URL so that it doesn't break the Vite server.
// The CLI will eventually stop passing in HOST,
// so we can remove this workaround after the next major release.
if (
  process.env.HOST &&
  (!process.env.SHOPIFY_APP_URL ||
    process.env.SHOPIFY_APP_URL === process.env.HOST)
) {
  process.env.SHOPIFY_APP_URL = process.env.HOST;
  delete process.env.HOST;
}

const host = new URL(process.env.SHOPIFY_APP_URL || "http://localhost")
  .hostname;

let hmrConfig;
if (host === "localhost") {
  hmrConfig = {
    protocol: "ws",
    host: "localhost",
    port: 64999,
    clientPort: 64999,
  };
} else {
  hmrConfig = {
    protocol: "wss",
    host: host,
    port: parseInt(process.env.FRONTEND_PORT!) || 8002,
    clientPort: 443,
  };
}

export default defineConfig({
  resolve: {
    alias: { "~": fileURLToPath(new URL("./app", import.meta.url)) },
  },
  server: {
    allowedHosts: [host],
    cors: {
      preflightContinue: true,
    },
    port: Number(process.env.PORT || 3000),
    hmr: hmrConfig,
    watch: {
      // A Python .venv in the project root has ~18k files; watching it starves the
      // dev server's file I/O and every SSR request times out (blank page).
      ignored: ["**/.venv/**"],
    },
    fs: {
      // See https://vitejs.dev/config/server-options.html#server-fs-allow for more information
      allow: ["app", "node_modules"],
    },
  },
  plugins: [
    tailwindcss(),
    reactRouter(),
    tsconfigPaths(),
  ],
  build: {
    assetsInlineLimit: 0,
  },
  optimizeDeps: {
    // Pre-bundle every client dep up front. If Vite discovers one mid-session it
    // re-optimizes, and an open tab can end up with two copies of react-router
    // ("useLoaderData must be used within a data router").
    include: [
      "@shopify/app-bridge-react",
      "@shopify/shopify-app-react-router/react",
      "react",
      "react-dom",
      "react-dom/client",
      "react-router",
      "react-router/dom",
      "lucide-react",
      "radix-ui",
      "class-variance-authority",
      "clsx",
      "tailwind-merge",
      // Hero mesh gradient: loaded via dynamic import(), so Vite can't see these at startup
      // and would otherwise re-optimize mid-session (blank page / SSR transport timeout).
      "@shadergradient/react",
      "@react-three/fiber",
      "three",
    ],
  },
}) satisfies UserConfig;
