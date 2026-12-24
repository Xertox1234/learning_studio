/**
 * Playwright for scripts/check-course.sh only: plays an imported course on the throwaway
 * check database's server. Run through the script, which sets COURSE_DIR, COURSE_CHECK_OUT,
 * COURSE_CHECK_PASSWORD and COURSE_CHECK_BASE_URL.
 *
 * Uses the installed Google Chrome (channel 'chrome'), so no Playwright browser is downloaded.
 * Traces, videos and Playwright's own screenshots are off: the spec takes its own, and a trace
 * would record the password typed at sign-in.
 */
import { defineConfig } from '@playwright/test'

const out = process.env.COURSE_CHECK_OUT

export default defineConfig({
  testDir: './tests/course-check',
  // One test plays the whole course, card by card.
  timeout: 15 * 60 * 1000,
  expect: { timeout: 10 * 1000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  outputDir: out ? `${out}/playwright` : 'test-results/course-check',
  use: {
    baseURL: process.env.COURSE_CHECK_BASE_URL || 'http://127.0.0.1:8010',
    channel: 'chrome',
    headless: true,
    viewport: { width: 1280, height: 900 },
    // No step may hang until the whole test's time runs out.
    actionTimeout: 15 * 1000,
    navigationTimeout: 30 * 1000,
    trace: 'off',
    video: 'off',
    screenshot: 'off',
  },
})
