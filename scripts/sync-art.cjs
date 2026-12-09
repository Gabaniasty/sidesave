// Copies the game pictures that ship with the engine (vendor/save-garage/ui/art), then this app's own pictures
// (build-resources/art), into public/art, where the app loads them from. Runs before every `npm run build` (the "prebuild" script), so local builds and the release workflow on
// Windows, macOS and Linux always ship the engine's own art. public/art is not in git.
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const src = path.join(root, 'vendor', 'save-garage', 'ui', 'art');
const dst = path.join(root, 'public', 'art');

if (!fs.existsSync(path.join(src, 'pictures.js'))) {
  console.error(`No engine art in ${src}. Fetch the engine first: git submodule update --init`);
  process.exit(1);
}
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true });
// this app's own pictures (official GTA VI artwork for the welcome and backgrounds), kept in git under build-resources
const own = path.join(root, 'build-resources', 'art');
if (fs.existsSync(own)) fs.cpSync(own, dst, { recursive: true });

// Pictures for the vehicles Save Garage has no photo of, drawn from its own 3D models (build-resources/vehicle-renders.json,
// files in build-resources/art/vehicles). Added to the picture index only where the engine has none, so a real photo
// in a later engine always wins.
const renders = path.join(root, 'build-resources', 'vehicle-renders.json');
if (fs.existsSync(renders)) {
  const extra = JSON.parse(fs.readFileSync(renders, 'utf8'));
  for (const [, file] of Object.values(extra)) {
    if (!fs.existsSync(path.join(dst, 'vehicles', file))) throw new Error(`vehicle-renders.json names a missing picture: ${file}`);
  }
  fs.appendFileSync(path.join(dst, 'pictures.js'),
    '\n// GTA 6 Unlocks: pictures drawn from Save Garage\'s 3D models for the vehicles with no photo (only where none is set)\n' +
    `(function (v, x) { for (var k in x) if (!v[k]) v[k] = x[k]; })(window.SG_ART.vehicles, ${JSON.stringify(extra)});\n`);
}
let files = 0;
const count = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) e.isDirectory() ? count(path.join(d, e.name)) : files++;
};
count(dst);
console.log(`Art copied to public/art (${files} files)`);
