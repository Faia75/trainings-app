import { defineConfig } from '@playwright/test'

// Klicktest gegen den fertigen Build. GitHub wird im Test nachgebildet, echte Daten sind nie beteiligt.
export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  webServer: { command: 'npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: !process.env.CI },
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 375, height: 812 },
    timezoneId: 'Europe/Zurich',
    locale: 'de-CH',
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
})
