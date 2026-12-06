import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
      '@forum': path.resolve(import.meta.dirname, './src/forum'),
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: [],
    // Playwright specs (tests/, e2e-tests/) are run by Playwright, not Vitest.
    include: ['src/**/*.{test,spec}.{js,jsx,ts,tsx}', 'scripts/**/*.test.mjs'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: [
        'node_modules/',
        'src/setupTests.js',
      ]
    }
  }
})
