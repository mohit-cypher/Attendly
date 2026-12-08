import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      workbox: { globIgnores: ["**/jspdf*","**/html2canvas*","**/purify*","**/index.es-*","**/write-excel-file*","**/read-excel-file*","**/jspdf.plugin*"] },
      includeAssets: ["favicon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "Attendly",
        short_name: "Attendly",
        description: "Staff attendance with phone, location and PIN verification",
        theme_color: "#0b1b2e",
        background_color: "#0b1b2e",
        display: "standalone",
        orientation: "portrait",
        start_url: "/",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: { navigateFallbackDenylist: [/^\/functions/, /^\/rest/, /^\/auth/], globPatterns: ["**/*.{js,css,html,svg,png,woff2}"] },
    }),
  ],
});
