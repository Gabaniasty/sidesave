// The support report: one text file a player saves and sends to the developer. It starts with "What probably went
// wrong" (plain findings from the logs and a fresh connection check), then everything needed to investigate: the PC,
// the app and engine, the connection check, the engine's current state, the app log (updates, fixes, recovery), the
// engine logs (this run and the last), the latest error snapshots, and the newest PS5 transfer logs.
// Secrets are masked (worker keys, tokens, sign-in links, e-mail addresses, the Windows user name).
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const applog = require('./applog.cjs');

function read(p, cap) {
  try {
    const b = fs.readFileSync(p);
    if (b.length <= cap) return b.toString('utf8');
    return `…(${b.length - cap} earlier bytes trimmed)…\n` + b.subarray(b.length - cap).toString('utf8');
  } catch {
    return '';
  }
}

function newest(dir, n, filter = () => true) {
  try {
    return fs
      .readdirSync(dir)
      .map((f) => path.join(dir, f))
      .filter(filter)
      .map((p) => ({ p, t: fs.statSync(p).mtimeMs }))
      .sort((a, b) => b.t - a.t)
      .slice(0, n)
      .map((x) => x.p);
  } catch {
    return [];
  }
}

/**
 * The engine's data folder, where it keeps saves, backups and transfer logs: the same place the engine picks
 * (vendor/save-garage/engine/app.py APP_SUPPORT). %LOCALAPPDATA%\SaveGarage on Windows,
 * ~/Library/Application Support/SaveGarage on a Mac, $XDG_DATA_HOME (or ~/.local/share)/SaveGarage on Linux.
 */
function engineDataDir() {
  if (process.platform === 'win32') return path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'SaveGarage');
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Library', 'Application Support', 'SaveGarage');
  return path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), 'SaveGarage');
}

/** The PS5 transfer logs of the newest sessions (<engine data>/consoles/<id>/sessions/<time>/…). */
function transferLogs(max) {
  const root = path.join(engineDataDir(), 'consoles');
  const sessions = [];
  for (const c of newest(root, 4, (p) => fs.statSync(p).isDirectory())) {
    for (const s of newest(path.join(c, 'sessions'), 3, (p) => fs.statSync(p).isDirectory())) sessions.push(s);
  }
  const out = [];
  for (const s of sessions.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs).slice(0, max)) {
    for (const sub of ['download', 'upload', '']) {
      for (const f of newest(path.join(s, sub), 4, (p) => /\.log$/i.test(p))) out.push(f);
    }
  }
  return out;
}

// Findings: what the logs say went wrong, most likely first. Only causes the app actually knows how to recognise.
const RULES = [
  [/CRYPT_E_NO_REVOCATION_CHECK|CRYPT_E_REVOCATION_OFFLINE/, 'Windows couldn’t check GarlicSaves’ certificate (antivirus web protection or the router blocking the revocation server). The app falls back to a best-effort check by itself.'],
  [/Could not resolve host|curl: \(6\)/, 'This PC’s DNS couldn’t find garlicsaves.com at some point (the app falls back to DNS over HTTPS).'],
  [/Failed to connect to|curl: \(7\)|Connection timed out/, 'Connections to GarlicSaves were refused or timed out (blocked network, VPN, or GarlicSaves down at that moment).'],
  [/garlic_unreachable|garlic_unavailable|HTTP 5\d\d|Unavailable\(/, 'GarlicSaves itself was down or overloaded for a while.'],
  [/rate.?limit|HTTP 429|RateLimited/i, 'GarlicSaves limited requests (too many at once from this account or network).'],
  [/key_timeout|key service/i, 'GarlicSaves’ key service was too slow for the PS5 transfer (their side; retry after a few minutes).'],
  [/console_timeout|stopped answering/i, 'The PS5 stopped answering mid-transfer (Wi-Fi drop, PS5 went to rest mode, or the firewall).'],
  [/upload_incomplete|Not every file/i, 'Not every file reached the PS5 during a send.'],
  [/power_timeout/, 'The PS5 power-button prompt wasn’t answered in time.'],
  [/KeyDisabled|key_disabled|refused the sign-in/i, 'GarlicSaves turned down the sign-in (expired or switched off): sign in again.'],
  [/Traceback \(most recent call last\)/, 'The save engine hit an unexpected error (traceback in the engine log below).'],
  [/stopped unexpectedly|engine restarted/i, 'The save engine stopped during the session (the app restarted it).'],
  [/\[update\] failed/, 'Updates failed to download or install (see the [update] lines).'],
  [/\[update\] install of .* didn't happen/, 'An update was downloaded but didn’t install (Windows permission declined, or antivirus stopped the installer).'],
  [/\[watchdog\]/, 'The app’s watchdog stepped in for a stuck task (see the [watchdog] lines).'],
  [/queued.{0,40}(\d{3,}) ?s|waited \d{3,} s in GarlicSaves' queue/i, 'Saves waited a long time in GarlicSaves’ queue (their side: busy).'],
];

function findings(text, net) {
  const out = [];
  if (net && Array.isArray(net.verdict)) {
    for (const v of net.verdict) if (v.status === 'bad' || v.status === 'warn') out.push(`${v.title}. ${v.detail}`);
  }
  for (const [re, msg] of RULES) {
    const m = text.match(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'));
    if (m) out.push(`${msg}  (seen ${m.length}×)`);
  }
  return out;
}

/**
 * Builds the report text. ctx: { app, engineState() -> Promise<object|null>, netCheck() -> Promise<object>,
 * logDir, engineLog, engineOldLog, updateStatus, installDir, engineExe }
 */
async function build(ctx) {
  const { app } = ctx;
  const [state, net] = await Promise.all([ctx.engineState().catch(() => null), ctx.netCheck().catch((e) => ({ error: String(e) }))]);
  const appLog = applog.tail(1024 * 1024);
  const eng = read(ctx.engineLog, 2 * 1024 * 1024);
  const engOld = read(ctx.engineOldLog, 1024 * 1024);
  const errs = newest(path.join(ctx.logDir, 'errors'), 3);
  const errText = errs.map((p) => `--- ${path.basename(p)} ---\n${read(p, 64 * 1024)}`).join('\n\n');
  const dts = transferLogs(2);
  const dtText = dts.map((p) => `--- ${p} ---\n${read(p, 96 * 1024)}`).join('\n\n');
  const all = [appLog, eng, engOld, errText, dtText].join('\n');

  const job = state && state.job;
  const facts = findings(all, net);
  if (job && job.status === 'error') facts.unshift(`The last task (${job.kind}) failed at “${job.stage}” with ${job.error && job.error.code ? `code ${job.error.code}` : 'no code'}.`);
  if (!facts.length) facts.push('Nothing in the logs matches a known problem. The full logs are below.');

  const mem = `${Math.round(os.totalmem() / 2 ** 30)} GB RAM, ${Math.round(os.freemem() / 2 ** 30)} GB free`;
  const lines = [
    `GTA 6 Unlocks support report`,
    `Made ${new Date().toISOString()} · app ${app.getVersion()} · ${os.type()} ${os.release()} (${os.arch()}) · ${mem}`,
    '',
    '=== What probably went wrong ===',
    ...facts.map((f, i) => `${i + 1}. ${f}`),
    '',
    '=== This PC ===',
    `System: ${os.version ? os.version() : ''} ${os.release()} ${os.arch()}${process.platform === 'linux' && process.env.APPIMAGE ? ' (AppImage)' : ''}`,
    `CPU: ${(os.cpus()[0] || {}).model || '?'} × ${os.cpus().length}`,
    `Locale: ${app.getLocale()} · time zone ${Intl.DateTimeFormat().resolvedOptions().timeZone} · uptime ${Math.round(os.uptime() / 3600)} h`,
    `App folder: ${ctx.installDir}`,
    `Engine: ${ctx.engineExe} (${fs.existsSync(ctx.engineExe) ? 'present' : 'MISSING'})`,
    `Updates: ${JSON.stringify(ctx.updateStatus || {})}`,
    '',
    '=== Connection check (just now) ===',
    JSON.stringify(net, null, 2),
    '',
    '=== Engine state (now) ===',
    JSON.stringify(state, null, 2),
    '',
    '=== App log (updates, connection fixes, recovery) ===',
    appLog || '(empty)',
    '',
    '=== Engine log (this run) ===',
    eng || '(empty)',
    '',
    '=== Engine log (previous run) ===',
    engOld || '(empty)',
    '',
    '=== Latest error snapshots ===',
    errText || '(none)',
    '',
    '=== Newest PS5 transfer logs ===',
    dtText || '(none)',
  ];
  return applog.redact(lines.join('\n'));
}

module.exports = { build, findings };
