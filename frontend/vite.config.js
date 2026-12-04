import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  
  server: {
    port: 3000,
    proxy: {
      // Proxy API requests to Django backend
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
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
      },
    },
  },
})