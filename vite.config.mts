import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import path from "path";

// The game server (server/bootstrap.ts) hosts this app:
// - dev:   Vite runs as middleware inside the game server (HMR through the same port)
// - build: `vite build` emits the static client into client-dist/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.ico", "apple-touch-icon.png", "mask-icon.svg"],
      manifest: {
        name: "Kovax: Sector Run",
        short_name: "Kovax",
        description: "Космическая игра выживания. Выбери форму, сражайся с врагами и выживай в секторах.",
        theme_color: "#0b0c0f",
        background_color: "#0b0c0f",
        display: "standalone",
        orientation: "any",
        start_url: "/",
        scope: "/",
        icons: [
          {
            src: "pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: "pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024, // 5 MiB
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api/, /^\/ws/],
        runtimeCaching: [
          {
            urlPattern: /^https?:\/\/.*\/api\/.*/i,
            handler: "NetworkFirst",
            options: {
              cacheName: "api-cache",
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 60 * 5, // 5 minutes
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
      // SW in yarn dev fights Vite HMR (onNeedRefresh → full reload). Prod build only.
      devOptions: {
        enabled: false,
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
    },
  },
  build: {
    outDir: "client-dist",
    target: "es2017",
    chunkSizeWarningLimit: 2500,
  },
  server: {
    // Not used for listening in dev (middleware mode), but Vite injects this
    // port into the HMR client config, so it must match the game server port.
    port: Number(process.env.PORT || 3000),
  },
});