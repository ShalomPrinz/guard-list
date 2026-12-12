import { defineConfig, devices } from '@playwright/test'

// E2E: the Vite dev app on :5173 against the real api/kv.ts handler on :3001 with Redis faked in
// memory (e2e/server/). Specs and their rules: docs/TESTING.md.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [
        ['list'],
        ['html', { open: 'never' }],
        ['json', { outputFile: 'playwright-report/results.json' }],
      ]
    : 'list',
  use: {
    baseURL: 'http://localhost:5173',
    ...devices['Pixel 7'],
    locale: 'he-IL',
    timezoneId: 'Asia/Jerusalem',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'npx tsx e2e/server/kv-server.ts',
      url: 'http://localhost:3001/__store?key=health',
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'npx vite --port 5173 --strictPort',
      url: 'http://localhost:5173',
      reuseExistingServer: !process.env.CI,
    },
  ],
})
