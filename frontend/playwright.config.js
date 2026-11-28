import { defineConfig, devices } from '@playwright/test';

/**
 * Functional E2E tests (spec §13). `npx playwright test` starts everything itself:
 *  - Django on :8001 with test settings and a fresh "aurobotix_e2e" database (see e2e/backend-server.mjs)
 *  - Vite on :5174 pointing at that API
 * Your normal dev servers (:8000 / :5173) and dev database are not touched.
 */
const API_URL = 'http://localhost:8001/api/v1';

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1, // tests share one seeded database
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:5174',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Optional: point at an already-installed Chrome/Chromium (unused on a normal setup).
    ...(process.env.PW_CHROMIUM_PATH ? { launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH } } : {}),
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, grepInvert: /@mobile/ },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, grep: /@mobile/ },
  ],
  webServer: [
    {
      command: 'node e2e/backend-server.mjs',
      url: `${API_URL}/health/`,
      timeout: 180_000,
      reuseExistingServer: false,
      stdout: 'ignore',
    },
    {
      command: 'npx vite --port 5174 --strictPort',
      url: 'http://localhost:5174',
      env: { VITE_API_BASE_URL: API_URL },
      timeout: 60_000,
      reuseExistingServer: false,
    },
  ],
});
