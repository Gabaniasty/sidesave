// The app's own log (logs\app.log, next to engine.log): what the desktop shell did and why — updates, connection
// checks and fixes, the engine starting and stopping, self-recovery steps, and errors from the page. One line each:
//   2026-12-07T12:00:00.000Z [update] downloaded 0.3.0 {"file":"…"}
// Kept to about 2 MB (the older half moves to app.old.log). Anything that looks like a key or token is masked, and the
// Windows user name in paths becomes %USERNAME%, so the file can be sent as is.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const MAX = 2 * 1024 * 1024;
let file = null;
let oldFile = null;

let user = '';
try {
  user = os.userInfo().username || '';
} catch {
  /* no user name */
}

/** Masks secrets and the user name in any text that goes into a log or a report. */
function redact(text) {
  let s = String(text);
  s = s.replace(/(X-(?:Worker-Key|SaveGarage-Token)\s*[:=]\s*)[^\s"',}]+/gi, '$1<hidden>');
  s = s.replace(/((?:"|')?(?:key|token|sg_token|workerKey|worker_key|password|secret)(?:"|')?\s*[:=]\s*(?:"|')?)([A-Za-z0-9_\-.]{12,})/gi, '$1<hidden>');
  s = s.replace(/([?&](?:sg_token|token|key)=)[^&\s"']+/gi, '$1<hidden>');
  s = s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '<email>');
  if (user && user.length > 1) {
    const esc = user.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // C:\Users\<name> (Windows), /Users/<name> (macOS), /home/<name> (Linux)
    s = s.replace(new RegExp(`([\\\\/](?:Users|home)[\\\\/])${esc}(?=[\\\\/]|$)`, 'gim'), '$1%USERNAME%');
  }
  return s;
}

function init(dir, header) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    file = path.join(dir, 'app.log');
    oldFile = path.join(dir, 'app.old.log');
    rotate();
    fs.appendFileSync(file, `\n=== ${header} · ${new Date().toISOString()} ===\n`);
  } catch {
    file = null;
  }
}

function rotate() {
  try {
    if (file && fs.statSync(file).size > MAX) fs.renameSync(file, oldFile);
  } catch {
    /* nothing to rotate */
  }
}

let writes = 0;
/** log('update', 'downloaded', { version }) */
function log(area, msg, data) {
  if (!file) return;
  let line = `${new Date().toISOString()} [${area}] ${msg}`;
  if (data !== undefined) {
    try {
      line += ' ' + (typeof data === 'string' ? data : JSON.stringify(data));
    } catch {
      /* unserialisable */
    }
  }
  try {
    fs.appendFileSync(file, redact(line).slice(0, 8000) + '\n');
    if (++writes % 200 === 0) rotate();
  } catch {
    /* disk full or locked: logging never breaks the app */
  }
}

function tail(cap) {
  const read = (p) => {
    try {
      return fs.readFileSync(p, 'utf8');
    } catch {
      return '';
    }
  };
  const all = read(oldFile) + read(file);
  return all.length > cap ? all.slice(all.length - cap) : all;
}

module.exports = { init, log, redact, tail, path: () => file };
