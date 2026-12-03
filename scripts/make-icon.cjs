// Draws the Windows icon (Lucide's open padlock, "lock-keyhole-open", on a violet tile) as a 512x512 PNG into
// build-resources/icon.png, which electron-builder turns into the window, taskbar and installer icon. Windows needs
// an icon there; inside the app itself there is no logo, only the name.
// Usage: npx electron scripts/make-icon.cjs
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const S = 512;
// lucide-react/dist/esm/icons/lock-keyhole-open.mjs (24x24 grid, stroke 2, round caps and joins)
const html = `<!doctype html><canvas id="c" width="${S}" height="${S}"></canvas><script>
const c = document.getElementById('c'), x = c.getContext('2d');
const r = ${S} * 0.235;
function tile(p) { x.beginPath(); x.roundRect(p, p, ${S} - 2 * p, ${S} - 2 * p, r); }
const g = x.createLinearGradient(0, 0, ${S}, ${S});
g.addColorStop(0, '#977dff'); g.addColorStop(0.55, '#6a4cff'); g.addColorStop(1, '#5233e6');
tile(${S} * 0.02); x.fillStyle = g; x.fill();
const h = x.createLinearGradient(0, 0, 0, ${S});
h.addColorStop(0, 'rgba(255,255,255,0.22)'); h.addColorStop(0.45, 'rgba(255,255,255,0)');
tile(${S} * 0.02); x.fillStyle = h; x.fill();
const k = ${S} * 0.56 / 24, o = (${S} - 24 * k) / 2;
x.save(); x.translate(o, o); x.scale(k, k);
x.strokeStyle = '#fff'; x.lineWidth = 2.25; x.lineCap = 'round'; x.lineJoin = 'round';
x.beginPath(); x.arc(12, 16, 1, 0, Math.PI * 2); x.stroke();
x.beginPath(); x.roundRect(3, 10, 18, 12, 2); x.stroke();
x.stroke(new Path2D('M7 10V7a5 5 0 0 1 9.33-2.5'));
x.restore();
</script>`;

app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false, width: S, height: S, webPreferences: { offscreen: true } });
  await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  const url = await w.webContents.executeJavaScript("document.getElementById('c').toDataURL('image/png')");
  const png = Buffer.from(url.split(',')[1], 'base64');
  const root = path.join(__dirname, '..');
  for (const f of ['build-resources/icon.png']) {
    fs.writeFileSync(path.join(root, f), png);
    console.log('wrote', f);
  }
  app.quit();
});
