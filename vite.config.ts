import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  assetsInclude: ['**/*.geojson'],
  json: {
    stringify: true,
  },
  build: {
    outDir: 'dist',
  },
  server: {
    proxy: {
      '/satellite': {
        target: 'https://server.arcgisonline.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/satellite/, '/ArcGIS/rest/services/World_Imagery/MapServer/tile'),
      },
      '/google-hybrid': {
        target: 'https://mt0.google.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/google-hybrid/, '/vt'),
      },
    },
  },
});
