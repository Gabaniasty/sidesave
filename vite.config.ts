import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// In development the save engine (Save Garage's local service) runs on 127.0.0.1:7283.
// The dev server forwards its API to it, so the app talks to one origin, exactly as it does
// when the engine serves the built app in production. The game art is served from public/art.
const ENGINE = process.env.ENGINE_URL ?? 'http://127.0.0.1:7283';

export default defineConfig({
  base: './',
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [react(), tailwindcss()],
  server: {
    port: 5183,
    proxy: {
      '/api': { target: ENGINE, changeOrigin: true },
    },
  },
});
