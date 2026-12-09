import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// In development the save engine (Save Garage's local service) runs on 127.0.0.1:7283.
// The dev server forwards its API to it, so the app talks to one origin, exactly as it does
// when the engine serves the built app in production. The game art is served from public/art.
const ENGINE = process.env.ENGINE_URL ?? 'http://127.0.0.1:7283';

// The 3D views reuse Save Garage's own viewer (ui/viewer3d.js, ui/garage3d.js) and the three.js 0.170.0 and meshopt
// decoder it bundles, straight from the vendored engine, so they stay in step with each engine update. Its modules
// import 'three' and 'three/addons/...' through an import map upstream; here these aliases do the same.
const SG_UI = fileURLToPath(new URL('./vendor/save-garage/ui', import.meta.url));

export default defineConfig({
  base: './',
  resolve: {
    alias: [
      { find: '@sg-ui', replacement: SG_UI },
      { find: /^three$/, replacement: `${SG_UI}/vendor/three/build/three.module.min.js` },
      { find: /^three\/addons\/(.*)$/, replacement: `${SG_UI}/vendor/three/examples/jsm/$1` },
      { find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
    ],
  },
  plugins: [react(), tailwindcss()],
  server: {
    port: 5183,
    proxy: {
      '/api': { target: ENGINE, changeOrigin: true },
    },
  },
});
