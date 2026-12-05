import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const CI = !!process.env.CI;

export default defineConfig({
  testDir: 'tests',
  globalSetup: './tests/global-setup.mjs',
  snapshotPathTemplate: 'tests/__snapshots__/{testFilePath}/{arg}{ext}',
  timeout: 60_000,
  expect: { timeout: 20_000 },
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: CI ? '100%' : '75%',                     // (measured: 75% of 16 cores beat 50% and 100%)
  reporter: CI ? [['list'], ['blob']] : 'list',      // CI: each shard writes a blob; the report job merges them into one HTML report
  use: {
    baseURL: `http://localhost:${PORT}/`,
    trace: 'retain-on-failure',
    acceptDownloads: true,
  },
  webServer: {
    command: 'node tests/server.mjs',
    env: { PORT: String(PORT) },
    url: `http://localhost:${PORT}/__ready`,                // (the server starts before globalSetup builds dist/)
    reuseExistingServer: !CI,
  },
  projects: [
    { name: 'unit', testMatch: 'unit/**/*.test.mjs' },
    {
      name: 'chromium',
      testMatch: 'e2e/**/*.spec.mjs',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 },
        launchOptions: { args: ['--enable-unsafe-swiftshader'] } },   // WebGL without a GPU (CI)
    },
  ],
});
