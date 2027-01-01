/**
 * Plays every practice session in a browser (tests/practice/). Needs the build, `npm run build`, and
 * no server: the test answers each request itself. PRACTICE_CHROME=1 uses the installed Google
 * Chrome, so that no Playwright browser has to be downloaded.
 */
import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/practice',
  timeout: 60 * 1000,
  expect: { timeout: 15 * 1000 },
  fullyParallel: true,
  workers: 4,
  retries: 0,
  reporter: [['list']],
  outputDir: 'test-results/practice',
  use: {
    channel: process.env.PRACTICE_CHROME ? 'chrome' : undefined,
    headless: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    trace: 'off',
    video: 'off',
    screenshot: 'only-on-failure',
  },
})
