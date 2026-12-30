import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  retries: 1,
  workers: 4,
  use: { baseURL: 'http://localhost:4173/radiosat/', locale: 'es-ES', timezoneId: 'Europe/Madrid' },
  webServer: { command: 'npm run build && npm run preview -- --port 4173 --strictPort', url: 'http://localhost:4173/radiosat/', reuseExistingServer: false,
    // The tests must not count as people.
    env: { VITE_LIVE_URL: 'ws://localhost:4999' }, timeout: 60_000 },
  projects: [
    { name: 'iphone', use: { ...devices['iPhone 15 Pro Max'] } },
    { name: 'safari', use: { ...devices['Desktop Safari'] } },
    { name: 'chrome', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  ],
})
