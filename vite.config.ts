import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// base './' damit die App auf GitHub Pages unter /trainings-app/ läuft
export default defineConfig({
  base: './',
  plugins: [
    react(),
    // Service Worker: legt die App beim ersten Öffnen mit Netz im Gerät ab, danach startet sie auch ohne Netz.
    // Daten (api.github.com) laufen nicht über den Service Worker, die puffert der Store selbst.
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script',
      manifest: false, // public/manifest.webmanifest bleibt
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
})
