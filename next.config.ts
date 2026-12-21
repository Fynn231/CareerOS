import type { NextConfig } from "next";

// `npm run build:pages` sets CAREEROS_STATIC_EXPORT=1 to produce the memory-only public demo
// (/, /quest, /tracker) as static files for GitHub Pages. The project site lives at
// https://<user>.github.io/CareerOS/, so every route and asset needs that base path.
const staticExport = process.env.CAREEROS_STATIC_EXPORT === "1";
const pagesBasePath = process.env.PAGES_BASE_PATH ?? "/CareerOS";

const nextConfig: NextConfig = {
  // The sign-in flow is pinned to http://127.0.0.1 (APP_ORIGIN and the Supabase callback), but the dev server
  // blocks every origin other than localhost by default, so no JavaScript loads and every button is dead.
  // Development only; has no effect on a production build or the static demo.
  // Keep evidence sessions free of dev overlays and generated untracked files.
  ...(process.env.NEXT_PUBLIC_CAREEROS_SANDBOX === "1" && { devIndicators: false, agentRules: false }),
  allowedDevOrigins: ["127.0.0.1"],
  // Node worker threads must resolve real parser files, not bundled module IDs.
  serverExternalPackages: ["@xmldom/xmldom", "yauzl"],
  // Disabled for the authenticated workspace: private, session-scoped responses
  // must not be cached or prefetched as static content. The public demo remains usable.
  cacheComponents: false,
  partialPrefetching: false,
  ...(staticExport && {
    output: "export",
    basePath: pagesBasePath,
    // Emit /tracker/index.html so GitHub Pages serves /CareerOS/tracker/ without rewrites.
    trailingSlash: true,
    env: { NEXT_PUBLIC_CAREEROS_STATIC_DEMO: "1" },
    // Tests import the hidden workspace routes, so the build-time typecheck would fail here.
    // `npm run typecheck` (CI) still checks the whole project with every route present.
    typescript: { ignoreBuildErrors: true },
  }),
  // Supported alternative build engine for environments that block Turbo's CSS-worker socket.
  // Use the identical installed Tailwind loader only on the global stylesheet.
  webpack(config) {
    config.module.rules.push({
      test: /[\\/]app[\\/]globals\.css$/,
      enforce: "pre",
      use: [{ loader: "@tailwindcss/turbopack" }],
    });
    return config;
  },
  turbopack: {
    rules: {
      // Keep component .module.css files on the native CSS-module pipeline.
      // Rewriting every CSS file as *.css strips their scoped class exports.
      "globals.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
