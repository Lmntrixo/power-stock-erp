import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["apple-touch-icon.png"],
      manifest: {
        name: "PowerStock",
        short_name: "PowerStock",
        description: "Gestion de stock et caisse multi-boutiques",
        theme_color: "#00875A",
        background_color: "#ffffff",
        display: "standalone",
        start_url: "/",
        icons: [
          {
            src: "/pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "/pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any maskable",
          },
        ],
      },
      workbox: {
        // Nettoie automatiquement les anciens caches après chaque déploiement
        cleanupOutdatedCaches: true,
        // Active immédiatement le nouveau Service Worker sans attendre la fermeture des onglets
        skipWaiting: true,
        clientsClaim: true,
        // Ne jamais intercepter les appels API ni les fichiers statiques backend
        navigateFallbackDenylist: [/^\/api\//, /^\/static\//],
      },
    }),
  ],
});