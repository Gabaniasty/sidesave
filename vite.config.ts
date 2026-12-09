import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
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

// The Teleport tab's map (ui/teleport-map.js) fetches its data from map/ (leonida.json, ground.bin.gz and so on,
// derived from the game's files), and the engine's teleport.py reads its ground grid from <ui>/map/ground.bin.gz, where
// <ui> is this built app in the packaged engine. So the vendored engine's ui/map/ is served as map/ here and copied into
// the build, and stays in step with each engine update.
const MAP_DIR = `${SG_UI}/map`;
const sgMap = (): Plugin => ({
  name: 'sg-map',
  configureServer(server) {
    server.middlewares.use('/map/', (req, res, next) => {
      const name = decodeURIComponent((req.url ?? '').split('?')[0].replace(/^\//, ''));
      if (!/^[\w.-]+$/.test(name) || !readdirSync(MAP_DIR).includes(name)) return next();
      res.setHeader('Content-Type', name.endsWith('.json') ? 'application/json' : name.endsWith('.webp') ? 'image/webp' : 'application/octet-stream');
      res.end(readFileSync(join(MAP_DIR, name)));
    });
  },
  generateBundle() {
    for (const name of readdirSync(MAP_DIR)) this.emitFile({ type: 'asset', fileName: `map/${name}`, source: readFileSync(join(MAP_DIR, name)) });
  },
});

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
  plugins: [react(), tailwindcss(), sgMap()],
  server: {
    port: 5183,
    proxy: {
      '/api': { target: ENGINE, changeOrigin: true },
    },
  },
});
