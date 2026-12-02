const { defineConfig, devices } = require('@playwright/test');
const path = require('node:path');

const apiBaseUrl = 'http://localhost:5000/api';

module.exports = defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? 'github' : 'html',
  timeout: 30000,
  expect: { timeout: 10000 },
  webServer: [
    {
      command: 'node start-api.mjs',
      cwd: path.join(__dirname, 'tests/e2e'),
      url: `${apiBaseUrl}/health`,
      reuseExistingServer: false,
      gracefulShutdown: { signal: 'SIGTERM', timeout: 10000 },
      timeout: 120000,
    },
    {
      command: 'npm run dev:store -- --strictPort',
      url: 'http://127.0.0.1:5173',
      env: { VITE_API_BASE_URL: apiBaseUrl },
      reuseExistingServer: false,
      timeout: 120000,
    },
    {
      command: 'npm run dev:admin -- --strictPort',
      url: 'http://127.0.0.1:5174/login',
      env: { VITE_API_BASE_URL: apiBaseUrl },
      reuseExistingServer: false,
      timeout: 120000,
    }
  ],
  use: {
    baseURL: 'http://localhost:5173',
    channel: process.env.PW_CHANNEL || (process.env.CI ? undefined : 'chrome'),
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'mobile-chromium',
      use: { ...devices['Pixel 7'] },
    }
  ],
});
