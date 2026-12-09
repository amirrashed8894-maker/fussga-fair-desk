import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "icons/icon-192.png", "icons/icon-512.png", "team/amir.jpg", "team/levent.jpg", "team/rana.jpg", "brand/fussga-logo.png"],
      manifest: {
        name: "FUSSGA Agrofoods",
        short_name: "FUSSGA",
        description: "Fair clients, orders, and branded briefs for FUSSGA Agrofoods",
        theme_color: "#7A1730",
        background_color: "#7A1730",
        display: "standalone",
        orientation: "portrait",
        start_url: "/",
        scope: "/",
        lang: "en",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        globPatterns: ["**/*.{js,css,html,svg,png,jpg,jpeg,ttf,wasm,gz,json}"],
        globIgnores: ["card/**"],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: "index.html",
        navigateFallbackDenylist: [/^\/tesseract\//, /^\/tessdata\//, /^\/fonts\//, /^\/team\//, /^\/brand\//, /^\/card\//],
        importScripts: ["sw-extra.js"],
      },
    }),
  ],
  server: { host: "0.0.0.0", port: 4317, strictPort: true },
  preview: { host: "0.0.0.0", port: 4317, strictPort: true },
});
