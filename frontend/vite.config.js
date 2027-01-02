import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

// https://vitejs.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [react(), tailwindcss()],

  // Django serves the build from STATIC_URL + 'react/' (see STATICFILES_DIRS and
  // build.outDir below). The built code must know that address: it preloads
  // lazy-loaded chunks by absolute path. The dev server serves from the root.
  base: command === 'build' ? '/static/react/' : '/',
  
  server: {
    port: 3000,
    proxy: {
      // Proxy API requests to Django backend
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      '/preview-frame': { target: 'http://localhost:8000', changeOrigin: true },
      '/concept-frame': { target: 'http://localhost:8000', changeOrigin: true },
      // Proxy authentication endpoints
      '/accounts': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      // Proxy static files if needed
      '/static': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      // Proxy media files
      '/media': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
  
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
      '@forum': path.resolve(import.meta.dirname, './src/forum'),
      '@components': path.resolve(import.meta.dirname, './src/components'),
      '@pages': path.resolve(import.meta.dirname, './src/pages'),
      '@hooks': path.resolve(import.meta.dirname, './src/hooks'),
      '@utils': path.resolve(import.meta.dirname, './src/utils'),
      '@styles': path.resolve(import.meta.dirname, './src/styles'),
      '@types': path.resolve(import.meta.dirname, './src/types'),
    },
  },
  
  build: {
    outDir: '../static/react',
    emptyOutDir: true,
    manifest: true,
    rolldownOptions: {
      input: {
        main: path.resolve(import.meta.dirname, 'index.html'),
        // The player of practice sessions, which the phone app opens (src/practice/).
        practice: path.resolve(import.meta.dirname, 'practice.html'),
      },
    },
  },
}))
