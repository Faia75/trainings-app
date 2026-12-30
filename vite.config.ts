import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'

/**
 * Inhaltsrichtlinie: Skripte nur aus der App selbst, Verbindungen nur zu GitHub. Eingeschleuster Code könnte das Token
 * so nicht an eine fremde Adresse schicken. Nur im fertigen Build, der Entwicklungsserver braucht mehr Rechte.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "connect-src 'self' https://api.github.com",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

// base './' damit die App auf GitHub Pages unter /trainings-app/ läuft
export default defineConfig({
  base: './',
  test: { include: ['tests/**/*.test.ts'] },
  plugins: [
    react(),
    {
      name: 'csp',
      transformIndexHtml: { order: 'post', handler: (html, ctx) => html.replace('<!-- CSP -->', ctx.server ? '' : `<meta http-equiv="Content-Security-Policy" content="${CSP}" />`) },
    },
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
        // Sonst wartet eine neue Version, bis alle Fenster der App zu sind (Hinweis dazu: src/lib/update.ts)
        skipWaiting: true,
        clientsClaim: true,
      },
    }),
  ],
})
