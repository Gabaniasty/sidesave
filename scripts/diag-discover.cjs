// Diagnostic: starts the installed engine the way the desktop app does, asks it to find the PS5 once,
// prints the answer and how long it took, then stops the engine. Usage: node scripts/diag-discover.cjs [engineExe]
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const http = require('node:http');

const exe = process.argv[2] || 'B:\\sidesave\\resources\\engine\\SidesaveEngine.exe';
const port = 56000 + Math.floor(Math.random() * 1000);
const token = crypto.randomBytes(32).toString('base64url');

const lifeline = process.env.DIAG_NO_LIFELINE ? {} : { SAVEGARAGE_LIFELINE: 'stdin' };
const engine = spawn(exe, [], {
  env: { ...process.env, SAVEGARAGE_DESKTOP: '1', SAVEGARAGE_NO_BROWSER: '1', SAVEGARAGE_PORT: String(port), SAVEGARAGE_TOKEN: token, SAVEGARAGE_SHELL: 'windows/diag', ...lifeline },
  stdio: [process.env.DIAG_NO_LIFELINE ? 'ignore' : 'pipe', 'pipe', 'pipe'],
  windowsHide: true,
});
engine.stdout.on('data', (d) => process.stdout.write('[engine] ' + d));
engine.stderr.on('data', (d) => process.stdout.write('[engine:err] ' + d));

function call(method, path, ms) {
  return new Promise((resolve) => {
    const req = http.request({ host: '127.0.0.1', port, path, method, headers: { 'X-SaveGarage-Token': token, 'Content-Type': 'application/json' }, timeout: ms }, (res) => {
      let b = '';
      res.on('data', (c) => (b += c));
      res.on('end', () => resolve(res.statusCode + ' ' + b.slice(0, 600)));
    });
    req.on('error', (e) => resolve('ERR ' + e.message));
    req.on('timeout', () => { req.destroy(); resolve('TIMEOUT'); });
    if (method === 'POST') req.write('{}');
    req.end();
  });
}

(async () => {
  for (let i = 0; i < 40; i++) {
    if ((await call('GET', '/api/state', 1000)).startsWith('200')) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  const t = Date.now();
  console.log('discover ->', await call('POST', '/api/discover', 70_000), `(${((Date.now() - t) / 1000).toFixed(1)} s)`);
  engine.stdin?.end();
  setTimeout(() => { engine.kill(); process.exit(0); }, 1500);
})();
