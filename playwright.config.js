// Playwright configuration for Learning Studio
// Testing JWT cookie authentication migration (PR #15)

import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e-tests',

  // Maximum time one test can run
  timeout: 30 * 1000,

  // Maximum time expect() should wait for condition
  expect: {
    timeout: 5000,
  },

  // Run tests in files in parallel
  fullyParallel: true,

  // Fail the build on CI if you accidentally left test.only in the source code
  forbidOnly: !!process.env.CI,

  // Retry on CI only
  retries: process.env.CI ? 2 : 0,

  // Opt out of parallel tests on CI
  workers: process.env.CI ? 1 : undefined,

  // Reporter to use
  reporter: [
    ['html'],
    ['list'],
    ['json', { outputFile: 'test-results/results.json' }]
  ],

  // Shared settings for all the projects below
  use: {
    // Base URL for navigation
    baseURL: 'http://localhost:3000',

    // Collect trace when retrying the failed test
    trace: 'on-first-retry',

    // Take screenshot on failure
    screenshot: 'only-on-failure',

    // Record video on failure
    video: 'retain-on-failure',
  },

  // Configure projects for major browsers
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },

    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },

    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },

    // Test against mobile viewports
    {
      name: 'Mobile Chrome',
      use: { ...devices['Pixel 5'] },
    },
    {
      name: 'Mobile Safari',
      use: { ...devices['iPhone 12'] },
    },
  ],

  // Playwright starts both servers (and reuses ones already running locally).
  // PYTHON lets CI point at its setup-python interpreter; locally the project
  // venv is the default. The e2e job in .github/workflows/e2e.yml seeds the
  // database and the test user before this runs.
  webServer: [
    {
      command: `${process.env.PYTHON || '.venv/bin/python'} manage.py runserver 127.0.0.1:8000`,
      url: 'http://127.0.0.1:8000',
      reuseExistingServer: !process.env.CI,
      timeout: 120 * 1000,
      env: {
        DJANGO_SETTINGS_MODULE: 'learning_community.settings.development',
      },
    },
    {
      command: 'npm --prefix frontend run dev -- --port 3000 --strictPort',
      url: 'http://localhost:3000',
      reuseExistingServer: !process.env.CI,
      timeout: 120 * 1000,
    },
  ],
});
