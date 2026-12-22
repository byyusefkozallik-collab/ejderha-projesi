import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    host: true,
    port: 5173
  },
  build: {
    target: 'es2020',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three/examples/jsm')) {
            return 'three-addons';
          }
          if (id.includes('node_modules/three')) {
            return 'three-core';
          }
          if (id.includes('/src/maps/mountain.js') || id.includes('\\src\\maps\\mountain.js')) {
            return 'map-mountain';
          }
          if (id.includes('/src/maps/bosphorus.js') || id.includes('\\src\\maps\\bosphorus.js')) {
            return 'map-bosphorus';
          }
        }
      }
    }
  }
});
