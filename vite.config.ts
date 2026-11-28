import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset base keeps the production build self-contained so it can be
  // wrapped by Capacitor (Android/iOS) and Tauri (desktop) without changes.
  base: './',
  server: {
    port: 5173,
  },
});
