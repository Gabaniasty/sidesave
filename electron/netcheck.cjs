// The connection check (setup step 1, the System page, and the support report) and its one-click fix.
//
// check() looks at what decides whether this PC can reach GarlicSaves and whether the PS5 can reach this PC:
//  - GarlicSaves over HTTPS with the same curl.exe and the same fallbacks the save engine uses
//    (scripts/patch-engine.py edit 3), so "Fine" here means fine for the engine;
//  - DNS for garlicsaves.com (IPv4 and IPv6 answers);
//  - IPv6 on each connected network adapter (the PS5 transfer uses it on some routers);
//  - the Windows network profile (Public or Private);
//  - the firewall rule that lets the PS5 connect back to the engine, and any block rules for the engine (Windows adds
//    those when someone presses Cancel on its "allow access" prompt; a block rule beats any allow rule).
//
// fix() makes the two system changes the check can recommend, in one elevated PowerShell run, so Windows asks for
// permission once (its own UAC prompt, which says what is asking). Nothing changes without that "Yes":
//  - turns IPv6 on for connected physical adapters where it's off;
//  - removes block rules for the engine and adds the allow rule for the local network only (the installer's rule).
//
// macOS and Linux: the GarlicSaves and DNS checks are the same (with the system's curl); everything else, and the fix,
// is electron/netcheck-posix.cjs.
const { spawn } = require('node:child_process');
const dns = require('node:dns').promises;
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const posix = require('./netcheck-posix.cjs');

const HOST = 'garlicsaves.com';
const WIN = process.platform === 'win32';
const CURL = WIN ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'curl.exe') : 'curl';
const DEVNULL = WIN ? 'NUL' : '/dev/null';
const PS = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const RULE = 'Sidesave engine';
const WAYS = [
  ['direct', []],
  ['revocation check best-effort', ['--ssl-revoke-best-effort']],
  ['IPv4 only', ['--ssl-revoke-best-effort', '-4']],
  ['DNS over HTTPS (1.1.1.1)', ['--ssl-revoke-best-effort', '-4', '--doh-url', 'https://1.1.1.1/dns-query']],
];

function run(cmd, args, { timeout = 20_000, input, env } = {}) {
  return new Promise((resolve) => {
    let out = '';
    let err = '';
    let done = false;
    let p;
    try {
      p = spawn(cmd, args, { windowsHide: true, env });
    } catch (e) {
      return resolve({ code: -1, out: '', err: String(e) });
    }
    const t = setTimeout(() => {
      if (!done) p.kill();
    }, timeout);
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('error', (e) => {
      done = true;
      clearTimeout(t);
      resolve({ code: -1, out, err: err + String(e) });
    });
    p.on('close', (code) => {
      done = true;
      clearTimeout(t);
      resolve({ code: code ?? -1, out, err });
    });
    if (input) p.stdin.end(input);
    else p.stdin.end();
  });
}

async function curlTry(extra, proxy, env) {
  const base = ['-q', '-sS', '-m', '12', '--connect-timeout', '8', '-o', DEVNULL];
  if (proxy) base.push('-x', proxy);
  const url = `https://${HOST}/`;
  const r = await run(CURL, [...base, '-w', '%{http_code} %{remote_ip} %{time_total}', ...extra, url], { timeout: 16_000, env });
  // Windows ships curl 8.8.0 on some builds; its Schannel build rejects -w on an https URL with exit 43 ("bad
  // argument") before anything is sent, so every way fails the same. Retry without -w and read the status from the
  // header dump (-D -). The engine does the same, so GarlicSaves works on these PCs — this just reports it honestly.
  if (r.code === 43) {
    const h = await run(CURL, [...base, '-D', '-', ...extra, url], { timeout: 16_000, env });
    const m = /HTTP\/\S+\s+(\d{3})/.exec(h.out);
    return { exit: h.code, http: m ? Number(m[1]) : 0, ip: '', ms: 0, err: h.err.trim().slice(0, 240), wBroken: true };
  }
  const [http, ip, secs] = r.out.trim().split(' ');
  return { exit: r.code, http: Number(http) || 0, ip: ip || '', ms: Math.round((Number(secs) || 0) * 1000), err: r.err.trim().slice(0, 240) };
}

/** GarlicSaves: direct, then the fallbacks until one answers. */
async function checkGarlic(proxy, env) {
  if (WIN && !fs.existsSync(CURL)) return { ok: false, mode: null, tries: [], missingCurl: true };
  const tries = [];
  for (const [name, extra] of WAYS) {
    const t = await curlTry(extra, proxy, env);
    // macOS and Linux use the system's curl; a Linux without it can't reach GarlicSaves at all (nor can the engine).
    if (!WIN && t.exit === -1 && /ENOENT/.test(t.err)) return { ok: false, mode: null, tries, missingCurl: true };
    tries.push({ way: name, ...t });
    if (t.exit === 0 && t.http > 0 && t.http < 500) return { ok: true, mode: name, tries };
    if (t.exit === 2) continue; // this curl doesn't know the option
  }
  return { ok: false, mode: null, tries };
}

async function checkDns() {
  const one = async (family) => {
    try {
      return (await dns.lookup(HOST, { family, all: true })).map((a) => a.address);
    } catch (e) {
      return { error: e.code || String(e) };
    }
  };
  return { v4: await one(4), v6: await one(6) };
}

// One PowerShell run for the Windows side: adapters with IPv6, network profiles, the firewall rule and block rules.
function windowsScript(exe) {
  const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
  return `
$ErrorActionPreference = 'SilentlyContinue'
$exe = ${q(exe)}
$adapters = @(Get-NetAdapter -Physical | Where-Object Status -eq 'Up' | ForEach-Object {
  $b = Get-NetAdapterBinding -Name $_.Name -ComponentID ms_tcpip6
  [pscustomobject]@{ name = $_.Name; desc = $_.InterfaceDescription; media = [string]$_.MediaType; ipv6 = [bool]$b.Enabled }
})
$profiles = @(Get-NetConnectionProfile | ForEach-Object {
  [pscustomobject]@{ name = $_.Name; alias = $_.InterfaceAlias; category = [string]$_.NetworkCategory; v4 = [string]$_.IPv4Connectivity; v6 = [string]$_.IPv6Connectivity }
})
$rule = @(Get-NetFirewallRule -DisplayName ${q(RULE)} | ForEach-Object {
  $af = $_ | Get-NetFirewallApplicationFilter
  $ad = $_ | Get-NetFirewallAddressFilter
  [pscustomobject]@{ enabled = [string]$_.Enabled; action = [string]$_.Action; profile = [string]$_.Profile; program = [string]$af.Program; remote = [string]($ad.RemoteAddress -join ',') }
})
$blocks = @(Get-NetFirewallApplicationFilter -Program $exe | Get-NetFirewallRule | Where-Object { $_.Action -eq 'Block' -and $_.Enabled -eq 'True' -and $_.Direction -eq 'Inbound' } | ForEach-Object {
  [pscustomobject]@{ name = $_.DisplayName; profile = [string]$_.Profile }
})
$fw = @(Get-NetFirewallProfile | ForEach-Object { [pscustomobject]@{ name = $_.Name; on = [string]$_.Enabled } })
[pscustomobject]@{ adapters = $adapters; profiles = $profiles; rule = $rule; blocks = $blocks; firewall = $fw } | ConvertTo-Json -Depth 4 -Compress
`;
}

async function checkWindows(exe) {
  if (!WIN) return { error: 'not windows' };
  const r = await run(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encode(windowsScript(exe))], {
    timeout: 45_000,
  });
  try {
    return JSON.parse(r.out.trim().split('\n').pop());
  } catch {
    return { error: (r.err || r.out || `PowerShell exit ${r.code}`).trim().slice(0, 300) };
  }
}

/** PowerShell's -EncodedCommand: the script as base64 UTF-16LE (a multi-line script can't go through stdin). */
const encode = (script) => Buffer.from(script, 'utf16le').toString('base64');

const arr = (x) => (Array.isArray(x) ? x : x ? [x] : []);

/** Full check: { at, garlic, dns, windows, verdict: [{ id, status: 'fine'|'fixed'|'warn'|'bad', title, detail, fix? }] } */
// On macOS and Linux everything past GarlicSaves and DNS is electron/netcheck-posix.cjs; `windows` is then null and
// `system` holds what that check read. `fixHint` is what the fix button says on this system.
async function check({ exe, proxy, log, env, appPath, workDir }) {
  const started = Date.now();
  const [garlic, dnsr, win, posixr] = await Promise.all([
    checkGarlic(proxy, env),
    checkDns(),
    WIN ? checkWindows(exe) : null,
    WIN ? null : posix.check({ exe, appPath, env, workDir }).catch((e) => ({ verdict: [{ id: 'system', status: 'warn', title: 'Couldn’t read the network settings', detail: String(e).slice(0, 200) }], raw: null })),
  ]);
  const verdict = [];

  // GarlicSaves
  if (garlic.missingCurl && !WIN) {
    verdict.push({ id: 'garlic', status: 'bad', title: 'curl is missing', detail: 'The app reaches GarlicSaves through curl. Install it (Debian/Ubuntu: sudo apt install curl; Fedora: sudo dnf install curl), then open the app again.' });
  } else if (garlic.missingCurl) {
    verdict.push({ id: 'garlic', status: 'bad', title: 'Windows’ curl.exe is missing', detail: 'The app reaches GarlicSaves through curl.exe, which Windows 10 (1803 or newer) and 11 include. Update Windows, then try again.' });
  } else if (garlic.ok && garlic.mode === 'direct') {
    const t = garlic.tries[0];
    const wq = garlic.tries.some((x) => x.wBroken);
    verdict.push({
      id: 'garlic',
      status: wq ? 'fixed' : 'fine',
      title: 'GarlicSaves answers',
      detail: wq
        ? 'The copy of curl Windows gave this PC has a known bug that was blocking sign-in and sending. The app now works around it by itself. Nothing to do.'
        : `Reached in ${t.ms} ms.`,
    });
  } else if (garlic.ok) {
    const first = garlic.tries[0];
    verdict.push({
      id: 'garlic',
      status: 'fixed',
      title: 'GarlicSaves answers',
      detail: `The usual way failed (${plainCurl(first)}), so the app uses “${garlic.mode}” instead. Nothing to do.`,
    });
  } else {
    const first = garlic.tries[0] || {};
    verdict.push({
      id: 'garlic',
      status: 'bad',
      title: 'GarlicSaves can’t be reached',
      detail: `${plainCurl(first)} Every fallback failed too. Check that garlicsaves.com opens in your browser; if it doesn’t, GarlicSaves itself may be down, or a VPN, antivirus web shield or parental filter is blocking it.`,
    });
  }

  // Windows side (macOS and Linux: electron/netcheck-posix.cjs)
  if (!WIN) {
    verdict.push(...((posixr && posixr.verdict) || []));
  } else if (win && !win.error) {
    const adapters = arr(win.adapters);
    const offV6 = adapters.filter((a) => a.ipv6 === false);
    if (!adapters.length) verdict.push({ id: 'ipv6', status: 'warn', title: 'No connected network adapter found', detail: 'Connect this PC to the same network as your PS5.' });
    else if (offV6.length) verdict.push({ id: 'ipv6', status: 'warn', title: `IPv6 is off on ${offV6.map((a) => a.name).join(', ')}`, detail: 'Some routers need it for the PS5 transfer. The fix turns it on for that adapter.', fix: true });
    else verdict.push({ id: 'ipv6', status: 'fine', title: 'IPv6 is on', detail: adapters.map((a) => a.name).join(', ') });

    const blocks = arr(win.blocks);
    const rules = arr(win.rule).filter((r) => r.enabled === 'True' && r.action === 'Allow');
    const anyProfile = rules.some((r) => /Any/i.test(r.profile) || (/Public/i.test(r.profile) && /Private/i.test(r.profile)));
    const fwOn = arr(win.firewall).some((p) => p.on === 'True');
    if (blocks.length) {
      verdict.push({ id: 'firewall', status: 'bad', title: 'Windows Firewall blocks the PS5 connection', detail: `There ${blocks.length === 1 ? 'is a block rule' : `are ${blocks.length} block rules`} for the save engine (usually from pressing Cancel on Windows’ “allow access” prompt). The fix removes ${blocks.length === 1 ? 'it' : 'them'}.`, fix: true });
    } else if (!fwOn) {
      verdict.push({ id: 'firewall', status: 'fine', title: 'Windows Firewall is off', detail: 'Nothing blocks the PS5. (Another firewall or antivirus may still.)' });
    } else if (!rules.length || !anyProfile) {
      const pub = arr(win.profiles).some((p) => p.category === 'Public');
      verdict.push({
        id: 'firewall',
        status: pub ? 'bad' : 'warn',
        title: rules.length ? 'The firewall rule doesn’t cover this network' : 'The firewall rule is missing',
        detail: pub
          ? 'Windows treats this network as Public, where the PS5 can’t connect back to this PC. The fix allows the save engine on your local network only.'
          : 'The fix adds the rule that lets the PS5 connect to this PC on your local network only.',
        fix: true,
      });
    } else {
      verdict.push({ id: 'firewall', status: 'fine', title: 'Firewall allows the PS5', detail: 'Local network only.' });
    }

    // Wi-Fi / network profile: a connected network set to Public hides this PC from the PS5. The firewall rule above
    // already lets the PS5 through on the local network whatever the profile, but Private is the setup Windows
    // recommends for a console transfer, so offer to set it.
    const live = arr(win.profiles).filter((p) => /Internet|LocalNetwork/.test(`${p.v4} ${p.v6}`));
    const pub = live.filter((p) => p.category === 'Public');
    if (pub.length) {
      verdict.push({
        id: 'profile',
        status: 'warn',
        title: `Your Wi-Fi is set to Public (${pub.map((p) => p.name).join(', ')})`,
        detail: 'On a Public network Windows hides this PC from other devices. Your PS5 can still reach it through the firewall rule above, but Private is the setup Windows recommends for a transfer. The fix sets this network to Private.',
        fix: true,
      });
    } else if (live.length) {
      verdict.push({ id: 'profile', status: 'fine', title: 'Wi-Fi is set to Private', detail: live.map((p) => p.name).join(', ') });
    }
  } else {
    verdict.push({ id: 'windows', status: 'warn', title: 'Couldn’t read the network settings', detail: (win && win.error) || 'PowerShell didn’t answer.' });
  }

  const result = {
    at: new Date().toISOString(),
    ms: Date.now() - started,
    platform: process.platform,
    garlic,
    dns: dnsr,
    windows: win,
    system: posixr ? posixr.raw : undefined,
    fixHint: WIN ? undefined : posix.fixHint,
    verdict,
  };
  log && log('net', `check: ${verdict.map((v) => `${v.id}=${v.status}`).join(' ')}`, { mode: garlic.mode, tries: garlic.tries.map((t) => `${t.way}:${t.exit}/${t.http}`) });
  return result;
}

function plainCurl(t) {
  if (!t || t.exit === undefined) return 'No answer.';
  if (/REVOCATION|CRYPT_E/i.test(t.err)) return 'Windows couldn’t check the site’s certificate (often antivirus web protection or the router).';
  if (t.exit === 6) return 'This PC’s DNS couldn’t find garlicsaves.com.';
  if (t.exit === 7) return 'The connection was refused or blocked.';
  if (t.exit === 28) return 'The connection timed out.';
  if (t.exit === 35) return 'The secure connection failed.';
  if (t.exit === 60) return 'The certificate wasn’t trusted (a proxy or antivirus may be intercepting HTTPS).';
  if (t.http >= 500) return `GarlicSaves answered with an error (HTTP ${t.http}).`;
  return `curl exit ${t.exit}${t.err ? `: ${t.err}` : ''}.`;
}

// ---------------------------------------------------------------- the fix (one UAC prompt)
function fixScript(exe, resultFile) {
  const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
  return `
$ErrorActionPreference = 'Continue'
$log = @()
try {
  Get-NetAdapter -Physical | Where-Object Status -eq 'Up' | ForEach-Object {
    $b = Get-NetAdapterBinding -Name $_.Name -ComponentID ms_tcpip6
    if ($b -and -not $b.Enabled) { Enable-NetAdapterBinding -Name $_.Name -ComponentID ms_tcpip6; $log += "IPv6 turned on for $($_.Name)" }
  }
} catch { $log += "IPv6: $($_.Exception.Message)" }
try {
  $exe = ${q(exe)}
  Get-NetFirewallApplicationFilter -Program $exe -ErrorAction SilentlyContinue | Get-NetFirewallRule | Where-Object { $_.Action -eq 'Block' } | ForEach-Object { $log += "Removed block rule: $($_.DisplayName)"; $_ | Remove-NetFirewallRule }
  Get-NetFirewallRule -DisplayName ${q(RULE)} -ErrorAction SilentlyContinue | Remove-NetFirewallRule
  New-NetFirewallRule -DisplayName ${q(RULE)} -Direction Inbound -Action Allow -Program $exe -Profile Any -RemoteAddress LocalSubnet -Enabled True | Out-Null
  $log += 'Firewall: save engine allowed on the local network'
} catch { $log += "Firewall: $($_.Exception.Message)" }
try {
  Get-NetConnectionProfile | Where-Object { $_.NetworkCategory -eq 'Public' -and ($_.IPv4Connectivity -match 'Internet|LocalNetwork' -or $_.IPv6Connectivity -match 'Internet|LocalNetwork') } | ForEach-Object {
    Set-NetConnectionProfile -InterfaceIndex $_.InterfaceIndex -NetworkCategory Private -ErrorAction Stop
    $log += "Network '$($_.Name)' set to Private"
  }
} catch { $log += "Network profile: $($_.Exception.Message)" }
$log | ConvertTo-Json -Compress | Set-Content -LiteralPath ${q(resultFile)} -Encoding UTF8
`;
}

/** Runs the fix elevated. Resolves { ok, declined?, steps: [] }. */
async function fix({ exe, workDir, log, env, appPath }) {
  if (!WIN) return posix.fix({ exe, workDir, log, env, appPath });
  fs.mkdirSync(workDir, { recursive: true });
  const script = path.join(workDir, 'network-fix.ps1');
  const result = path.join(workDir, 'network-fix.json');
  try {
    fs.unlinkSync(result);
  } catch {
    /* none */
  }
  fs.writeFileSync(script, '\ufeff' + fixScript(exe, result), 'utf8');
  log && log('net', 'fix: asking Windows for permission');
  const outer = `try { $p = Start-Process -FilePath '${PS.replace(/'/g, "''")}' -Verb RunAs -Wait -PassThru -WindowStyle Hidden -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-File','"${script.replace(/'/g, "''")}"'; exit $p.ExitCode } catch { exit 1223 }`;
  const r = await run(PS, ['-NoProfile', '-NonInteractive', '-EncodedCommand', encode(outer)], { timeout: 180_000 });
  if (r.code === 1223) {
    log && log('net', 'fix: permission declined');
    return { ok: false, declined: true, steps: [] };
  }
  let steps = [];
  try {
    steps = arr(JSON.parse(fs.readFileSync(result, 'utf8').replace(/^\ufeff/, '')));
  } catch {
    /* no result */
  }
  log && log('net', `fix: done (exit ${r.code})`, steps);
  return { ok: r.code === 0 && steps.length > 0, steps };
}

module.exports = { check, fix, checkGarlic, HOST, platform: () => `${os.type()} ${os.release()}` };
