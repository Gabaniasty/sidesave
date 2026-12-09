// The connection check and its fix on macOS and Linux (electron/netcheck.cjs does Windows, and calls this elsewhere).
//
// What the PS5 Data Transfer needs, whatever the system: the computer on the same home network as the PS5 (not a
// guest network, no VPN), and the PS5 able to connect back to the save engine on TCP 1004-1005 and UDP 1006
// (link-local IPv6 too: some PS5s fetch the save over it). check() looks at:
//
//  every system  - a home-network (private IPv4) connection, IPv6 on it, and VPN-looking interfaces;
//  macOS         - the application firewall: on, "Block all incoming connections", and whether the save engine is
//                  allowed; and macOS 15's Local Network permission (a connection to the router fails with "no route
//                  to host" while GTA 6 Unlocks isn't allowed);
//  Linux         - ports 1004-1006, which Linux keeps for root unless net.ipv4.ip_unprivileged_port_start allows them;
//                  ufw and firewalld (the two firewalls desktop distributions turn on).
//
// fix() changes only what the check flagged, after the player clicks the button that lists it, in one run behind the
// system's own password prompt (macOS: osascript "with administrator privileges"; Linux: pkexec). Nothing changes
// without that password. Opening macOS' Local Network settings needs no password: macOS has no way to grant it for the
// player, so the fix opens the right page.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const MAC = process.platform === 'darwin';
const LINUX = process.platform === 'linux';
const SOCKETFILTERFW = '/usr/libexec/ApplicationFirewall/socketfilterfw';
const LOCAL_NETWORK_PANE = 'x-apple.systempreferences:com.apple.preference.security?Privacy_LocalNetwork';
const SYSCTL_FILE = '/etc/sysctl.d/99-gta6unlocks.conf';
const MARKER = 'linux-fix.json';

function run(cmd, args, { timeout = 15_000, env } = {}) {
  return new Promise((resolve) => {
    let out = '';
    let err = '';
    let done = false;
    let p;
    try {
      p = spawn(cmd, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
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
  });
}

const exists = (p) => {
  try {
    fs.accessSync(p, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
};
function which(name, env) {
  const dirs = String((env && env.PATH) || process.env.PATH || '').split(':').concat(['/usr/sbin', '/usr/bin', '/sbin', '/bin']);
  for (const d of dirs) if (d && exists(path.join(d, name))) return path.join(d, name);
  return null;
}

// ---------------------------------------------------------------- network interfaces (every system)
const VIRTUAL = /^(lo|docker|br-|veth|virbr|vmnet|vboxnet|vnic|llw|awdl|anpi|bridge|ap\d|gif|stf|p2p)/i;
const VPN = /^(utun|tun|tap|wg|ppp|ipsec|nordlynx|proton|mullvad|tailscale|zt|ztun|cscotun|gpd)/i;

function isPrivate4(a) {
  const [x, y] = a.split('.').map(Number);
  return x === 10 || (x === 172 && y >= 16 && y <= 31) || (x === 192 && y === 168);
}

/** "192.168.1.23/24" -> "192.168.1.0/24" */
function network4(cidr) {
  const [ip, bits] = String(cidr).split('/');
  const n = Number(bits);
  if (!ip || !(n >= 8 && n <= 30)) return null;
  const v = ip.split('.').reduce((a, o) => (a << 8) + Number(o), 0) >>> 0;
  const m = n === 0 ? 0 : (~0 << (32 - n)) >>> 0;
  const base = (v & m) >>> 0;
  return `${[base >>> 24, (base >>> 16) & 255, (base >>> 8) & 255, base & 255].join('.')}/${n}`;
}

function interfaces() {
  const all = os.networkInterfaces();
  const lan = [];
  const vpn = [];
  for (const [name, addrs] of Object.entries(all)) {
    const v4 = (addrs || []).filter((a) => a.family === 'IPv4' && !a.internal);
    const v6ll = (addrs || []).some((a) => a.family === 'IPv6' && !a.internal && /^fe80:/i.test(a.address));
    if (VPN.test(name) && v4.length) vpn.push({ name, address: v4[0].address });
    else if (!VIRTUAL.test(name) && !VPN.test(name)) {
      for (const a of v4) if (isPrivate4(a.address)) lan.push({ name, address: a.address, cidr: a.cidr, subnet: network4(a.cidr), ipv6: v6ll });
    }
  }
  return { lan, vpn };
}

// ---------------------------------------------------------------- macOS
async function macFirewall(exe, appPath, env) {
  if (!exists(SOCKETFILTERFW)) return { error: 'socketfilterfw not found' };
  const state = await run(SOCKETFILTERFW, ['--getglobalstate'], { env });
  const on = /enabled|State = [12]/i.test(state.out) && !/disabled|State = 0/i.test(state.out);
  if (!on) return { on: false };
  const all = await run(SOCKETFILTERFW, ['--getblockall'], { env });
  // "Firewall has block all state set to enabled." (or "Block all DISABLED!" on older macOS); State = 2 is block-all.
  const blockAll = /State = 2/.test(state.out) || (!/DISABLED/i.test(all.out) && /block all|enabled|State = 1/i.test(all.out));
  const appState = async (p) => {
    if (!p) return 'none';
    const r = await run(SOCKETFILTERFW, ['--getappblocked', p], { env });
    const o = `${r.out} ${r.err}`;
    if (/not part of the firewall|not found|no such|doesn't exist/i.test(o)) return 'unlisted';
    if (/\bpermitted\b|\ballow(ed)?\b|not blocked/i.test(o)) return 'allowed';
    if (/\bblocked\b/i.test(o)) return 'blocked';
    return 'unknown';
  };
  const engine = await appState(exe);
  const bundle = await appState(appPath);
  return { on: true, blockAll, engine, bundle, raw: { state: state.out.trim(), blockAll: all.out.trim() } };
}

async function defaultGateway(env) {
  const r = await run('/sbin/route', ['-n', 'get', 'default'], { env, timeout: 5000 });
  const m = /gateway:\s*([0-9.]+)/.exec(r.out);
  return m ? m[1] : null;
}

/**
 * macOS 15 asks before an app reaches devices on the local network. Until the player allows it, connections to the
 * home network fail with "no route to host" (EHOSTUNREACH), which is exactly what a blocked transfer looks like. A
 * quick connection to the router shows it (and makes macOS ask, if it hasn't yet). 'unknown' when the router doesn't
 * answer either way.
 */
async function localNetworkAccess(env) {
  if (Number(os.release().split('.')[0]) < 24) return { state: 'not-needed' }; // before macOS 15 there's no such switch
  const gw = await defaultGateway(env);
  if (!gw || !isPrivate4(gw)) return { state: 'unknown', gateway: gw };
  const tryPort = (port) =>
    new Promise((resolve) => {
      const s = net.connect({ host: gw, port, timeout: 2500 });
      const end = (state, code) => {
        s.destroy();
        resolve({ state, code, gateway: gw, port });
      };
      s.once('connect', () => end('allowed'));
      s.once('timeout', () => end('unknown', 'timeout'));
      s.once('error', (e) => end(e.code === 'EHOSTUNREACH' || e.code === 'ENETUNREACH' ? 'denied' : e.code === 'ECONNREFUSED' ? 'allowed' : 'unknown', e.code));
    });
  let r = await tryPort(80);
  if (r.state === 'unknown') r = await tryPort(53);
  return r;
}

// ---------------------------------------------------------------- Linux
function unprivilegedPortStart() {
  try {
    return Number(fs.readFileSync('/proc/sys/net/ipv4/ip_unprivileged_port_start', 'utf8').trim());
  } catch {
    return null;
  }
}

function ufwEnabled() {
  try {
    return /^\s*ENABLED\s*=\s*yes/im.test(fs.readFileSync('/etc/ufw/ufw.conf', 'utf8'));
  } catch {
    return false;
  }
}

async function firewalld(lanIface, env) {
  const fc = which('firewall-cmd', env);
  if (!fc) return { running: false };
  const st = await run(fc, ['--state'], { env, timeout: 8000 });
  if (st.code !== 0 || !/running/i.test(st.out)) return { running: false };
  let zone = '';
  if (lanIface) {
    const z = await run(fc, [`--get-zone-of-interface=${lanIface}`], { env, timeout: 8000 });
    if (z.code === 0) zone = z.out.trim();
  }
  if (!zone) {
    const d = await run(fc, ['--get-default-zone'], { env, timeout: 8000 });
    zone = d.code === 0 ? d.out.trim() : '';
  }
  const q = async (port) => {
    const r = await run(fc, [...(zone ? [`--zone=${zone}`] : []), `--query-port=${port}`], { env, timeout: 8000 });
    return r.code === 0 ? true : r.code === 1 ? false : null;
  };
  const tcp = await q('1004-1005/tcp');
  const udp = await q('1006/udp');
  return { running: true, zone, open: tcp === true && udp === true, unknown: tcp === null || udp === null };
}

function readMarker(workDir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(workDir, MARKER), 'utf8'));
  } catch {
    return {};
  }
}

// ---------------------------------------------------------------- the check
/** { verdict: [...], raw: {...} } in the shape netcheck.cjs uses (id, status, title, detail, fix?). */
async function check({ exe, appPath, env, workDir }) {
  const verdict = [];
  const raw = { platform: process.platform, release: os.release() };
  const { lan, vpn } = interfaces();
  raw.lan = lan;
  raw.vpn = vpn;

  // Home network
  if (!lan.length) {
    verdict.push({ id: 'lan', status: 'bad', title: 'No home-network connection found', detail: 'Connect this computer to the same Wi-Fi or router as your PS5 (not a guest network or a phone hotspot that keeps devices apart).' });
  } else {
    verdict.push({ id: 'lan', status: 'fine', title: 'On a home network', detail: lan.map((l) => `${l.name} ${l.address}`).join(', ') });
    const noV6 = lan.filter((l) => !l.ipv6);
    if (noV6.length) {
      const names = noV6.map((l) => l.name).join(', ');
      verdict.push({
        id: 'ipv6',
        status: 'warn',
        title: `IPv6 is off on ${names}`,
        detail: MAC
          ? 'Some PS5s send the save over IPv6. Turn it on: System Settings › Network › your connection › Details › TCP/IP › Configure IPv6: Automatically.'
          : `Some PS5s send the save over IPv6. Turn it on for this connection: in a terminal, nmcli connection modify "<your connection>" ipv6.method auto, then reconnect (or set IPv6 to Automatic in your network settings).`,
      });
    } else {
      verdict.push({ id: 'ipv6', status: 'fine', title: 'IPv6 is on', detail: lan.map((l) => l.name).join(', ') });
    }
  }
  if (vpn.length) {
    verdict.push({
      id: 'vpn',
      status: 'warn',
      title: `A VPN looks connected (${vpn.map((v) => v.name).join(', ')})`,
      detail: 'Turn off any VPN (and any “TUN” or system-proxy mode) while you use the app. The PS5 has to reach this computer directly on your home network.',
    });
  }

  if (MAC) {
    const fw = await macFirewall(exe, appPath, env);
    raw.firewall = fw;
    if (fw.error) {
      verdict.push({ id: 'firewall', status: 'warn', title: 'Couldn’t read the macOS firewall', detail: fw.error });
    } else if (!fw.on) {
      verdict.push({ id: 'firewall', status: 'fine', title: 'macOS firewall is off', detail: 'Nothing on this Mac blocks the PS5. (Another firewall app may still.)' });
    } else if (fw.blockAll) {
      verdict.push({ id: 'firewall', status: 'bad', title: 'The macOS firewall blocks all incoming connections', detail: '“Block all incoming connections” is on, so the PS5 can’t connect to this Mac. The fix turns that setting off and allows GTA 6 Unlocks’ save engine. (macOS asks for your password.)', fix: true });
    } else if (fw.engine === 'blocked' || fw.bundle === 'blocked') {
      verdict.push({ id: 'firewall', status: 'bad', title: 'The macOS firewall blocks GTA 6 Unlocks', detail: 'The PS5 can’t connect to the save engine. The fix allows it in the firewall. (macOS asks for your password.)', fix: true });
    } else if (fw.engine === 'allowed' || fw.bundle === 'allowed') {
      verdict.push({ id: 'firewall', status: 'fine', title: 'macOS firewall allows the PS5', detail: 'GTA 6 Unlocks is allowed to accept incoming connections.' });
    } else {
      verdict.push({ id: 'firewall', status: 'warn', title: 'The macOS firewall hasn’t been told about GTA 6 Unlocks', detail: 'During the transfer macOS may ask whether to allow incoming connections: click Allow. Or let the fix allow the save engine now. (macOS asks for your password.)', fix: true });
    }

    const ln = await localNetworkAccess(env);
    raw.localNetwork = ln;
    if (ln.state === 'denied') {
      verdict.push({ id: 'localnet', status: 'bad', title: 'macOS blocks GTA 6 Unlocks from your local network', detail: 'Turn on GTA 6 Unlocks in System Settings › Privacy & Security › Local Network, then quit and open the app again. The fix opens that page.', fix: true });
    } else if (ln.state === 'allowed') {
      verdict.push({ id: 'localnet', status: 'fine', title: 'Local Network access is allowed', detail: `The router (${ln.gateway}) answered.` });
    }
  }

  if (LINUX) {
    const start = unprivilegedPortStart();
    const root = typeof process.getuid === 'function' && process.getuid() === 0;
    raw.unprivilegedPortStart = start;
    if (root || (start !== null && start <= 1004)) {
      verdict.push({ id: 'ports', status: 'fine', title: 'Ports 1004-1006 can be used', detail: root ? 'Running as root.' : `net.ipv4.ip_unprivileged_port_start is ${start}.` });
    } else {
      verdict.push({
        id: 'ports',
        status: 'bad',
        title: 'Linux keeps ports 1004-1006 for the system',
        detail: `The PS5 connects to this computer on ports 1004-1006, and Linux only lets root use ports below ${start ?? 1024}. The fix lets programs use ports from 1004 up (net.ipv4.ip_unprivileged_port_start=1004, kept in ${SYSCTL_FILE}; delete that file to undo). Linux asks for your password.`,
        fix: true,
      });
    }

    const subnets = [...new Set(lan.map((l) => l.subnet).filter(Boolean))];
    const marker = workDir ? readMarker(workDir) : {};
    const fwd = await firewalld(lan[0] && lan[0].name, env);
    raw.ufw = ufwEnabled();
    raw.firewalld = fwd;
    if (raw.ufw) {
      const done = subnets.length && subnets.every((s) => (marker.ufw || []).includes(s));
      verdict.push(
        done
          ? { id: 'firewall', status: 'fine', title: 'ufw allows the PS5', detail: `Rules for ${subnets.join(', ')} were added by this app.` }
          : {
              id: 'firewall',
              status: 'warn',
              title: 'The ufw firewall is on',
              detail: `It may stop the PS5 from connecting. The fix allows TCP 1004-1005 and UDP 1006 from your home network only (${subnets.join(', ') || 'your network'}, and link-local IPv6). Linux asks for your password.`,
              fix: subnets.length > 0,
            },
      );
    } else if (fwd.running) {
      if (fwd.open) verdict.push({ id: 'firewall', status: 'fine', title: 'firewalld allows the PS5', detail: `TCP 1004-1005 and UDP 1006 are open in the ${fwd.zone} zone.` });
      else
        verdict.push({
          id: 'firewall',
          status: fwd.unknown ? 'warn' : 'bad',
          title: fwd.unknown ? 'firewalld is on' : 'firewalld blocks the PS5',
          detail: `The fix opens TCP 1004-1005 and UDP 1006 in firewalld's ${fwd.zone || 'default'} zone (now and after a restart). Linux asks for your password.`,
          fix: true,
        });
    } else {
      verdict.push({ id: 'firewall', status: 'fine', title: 'No ufw or firewalld firewall is on', detail: 'If you use another firewall, allow TCP 1004-1005 and UDP 1006 from your PS5.' });
    }
  }

  return { verdict, raw };
}

// ---------------------------------------------------------------- the fix
const sq = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;

async function fixMac({ exe, appPath, env, log, current }) {
  const steps = [];
  const fw = current.verdict.find((v) => v.id === 'firewall' && v.fix);
  const ln = current.verdict.find((v) => v.id === 'localnet' && v.fix);
  let declined = false;
  let ok = true;
  if (fw) {
    const blockAll = current.raw.firewall && current.raw.firewall.blockAll;
    const targets = [exe, appPath].filter(Boolean);
    const cmds = [];
    if (blockAll) cmds.push(`${SOCKETFILTERFW} --setblockall off`);
    for (const t of targets) cmds.push(`${SOCKETFILTERFW} --add ${sq(t)}`, `${SOCKETFILTERFW} --unblockapp ${sq(t)}`);
    // The shell command goes to AppleScript as an argument (argv), so no quoting is needed on the AppleScript side.
    const script = [
      'on run argv',
      'do shell script (item 1 of argv) with prompt "GTA 6 Unlocks wants to let your PS5 connect to it through the macOS firewall." with administrator privileges',
      'end run',
    ];
    log && log('net', 'fix: asking macOS for permission (firewall)');
    const r = await run('/usr/bin/osascript', [...script.flatMap((l) => ['-e', l]), cmds.join(' && ')], { env, timeout: 180_000 });
    if (r.code !== 0) {
      ok = false;
      if (/-128|cancel/i.test(r.err)) {
        declined = true;
        steps.push('Firewall: the password prompt was cancelled, nothing changed');
      } else steps.push(`Firewall: ${r.err.trim().slice(0, 200) || `osascript exit ${r.code}`}`);
    } else {
      if (blockAll) steps.push('Firewall: “Block all incoming connections” turned off');
      steps.push('Firewall: GTA 6 Unlocks’ save engine allowed');
    }
  }
  if (ln) {
    const r = await run('/usr/bin/open', [LOCAL_NETWORK_PANE], { env, timeout: 10_000 });
    steps.push(r.code === 0 ? 'Opened System Settings › Local Network: turn on GTA 6 Unlocks, then quit and reopen the app' : 'Open System Settings › Privacy & Security › Local Network and turn on GTA 6 Unlocks');
  }
  return { ok: ok && steps.length > 0, declined, steps };
}

async function fixLinux({ env, log, workDir, current }) {
  const needPorts = current.verdict.some((v) => v.id === 'ports' && v.fix);
  const fw = current.verdict.find((v) => v.id === 'firewall' && v.fix);
  const subnets = [...new Set((current.raw.lan || []).map((l) => l.subnet).filter(Boolean))];
  const lines = ['#!/bin/sh', 'RES="$1"', ': > "$RES"', 'say() { printf "%s\\n" "$1" >> "$RES"; }'];
  const manual = [];
  if (needPorts) {
    lines.push(
      'if sysctl -w net.ipv4.ip_unprivileged_port_start=1004 >/dev/null 2>&1; then',
      `  if printf "%s\\n" "# GTA 6 Unlocks: lets the app receive the PS5 Data Transfer on ports 1004-1006. Delete this file to undo." "net.ipv4.ip_unprivileged_port_start=1004" > ${sq(SYSCTL_FILE)}; then say "Ports 1004-1006: allowed (kept after a restart)"; else say "Ports 1004-1006: allowed until the next restart"; fi`,
      'else say "Ports 1004-1006: could not change them (sysctl failed)"; fi',
    );
    manual.push('sudo sysctl -w net.ipv4.ip_unprivileged_port_start=1004');
  }
  let ufwSubnets = [];
  if (fw && current.raw.ufw) {
    ufwSubnets = subnets;
    for (const s of subnets) {
      lines.push(
        `if ufw allow proto tcp from ${s} to any port 1004:1005 comment "GTA 6 Unlocks PS5" >/dev/null && ufw allow proto udp from ${s} to any port 1006 comment "GTA 6 Unlocks PS5" >/dev/null; then say "ufw: PS5 allowed from ${s}"; else say "ufw: could not add the rules for ${s}"; fi`,
      );
      manual.push(`sudo ufw allow proto tcp from ${s} to any port 1004:1005`, `sudo ufw allow proto udp from ${s} to any port 1006`);
    }
    lines.push('ufw allow proto tcp from fe80::/10 to any port 1004:1005 comment "GTA 6 Unlocks PS5" >/dev/null 2>&1 && ufw allow proto udp from fe80::/10 to any port 1006 comment "GTA 6 Unlocks PS5" >/dev/null 2>&1 && say "ufw: PS5 allowed over link-local IPv6"');
  } else if (fw && current.raw.firewalld && current.raw.firewalld.running) {
    const z = current.raw.firewalld.zone ? `--zone=${sq(current.raw.firewalld.zone)} ` : '';
    lines.push(
      `if firewall-cmd ${z}--add-port=1004-1005/tcp --add-port=1006/udp >/dev/null && firewall-cmd --permanent ${z}--add-port=1004-1005/tcp --add-port=1006/udp >/dev/null; then say "firewalld: TCP 1004-1005 and UDP 1006 opened${current.raw.firewalld.zone ? ` in the ${current.raw.firewalld.zone} zone` : ''}"; else say "firewalld: could not open the ports"; fi`,
    );
    manual.push(`sudo firewall-cmd ${z}--add-port=1004-1005/tcp --add-port=1006/udp`, `sudo firewall-cmd --permanent ${z}--add-port=1004-1005/tcp --add-port=1006/udp`);
  }
  if (lines.length === 4) return { ok: false, steps: ['Nothing here can be fixed automatically.'] };

  const pkexec = which('pkexec', env);
  if (!pkexec) {
    return { ok: false, steps: ['pkexec isn’t installed, so the app can’t ask for your password. Run these in a terminal:', ...manual] };
  }
  fs.mkdirSync(workDir, { recursive: true });
  const script = path.join(workDir, 'network-fix.sh');
  const result = path.join(workDir, 'network-fix.txt');
  try {
    fs.unlinkSync(result);
  } catch {
    /* none */
  }
  fs.writeFileSync(script, lines.join('\n') + '\n', { mode: 0o644 });
  log && log('net', 'fix: asking Linux for permission (pkexec)');
  const r = await run(pkexec, ['/bin/sh', script, result], { env, timeout: 180_000 });
  // pkexec: 126 = the dialog was dismissed, 127 = not authorised (wrong password or no polkit agent).
  if (r.code === 126 || r.code === 127) {
    log && log('net', `fix: permission declined (pkexec ${r.code})`);
    return { ok: false, declined: true, steps: r.code === 127 ? ['The password wasn’t accepted (or no password prompt could open). You can also run these in a terminal:', ...manual] : [] };
  }
  let steps = [];
  try {
    steps = fs.readFileSync(result, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean);
  } catch {
    /* no result */
  }
  if (ufwSubnets.length && steps.some((s) => s.startsWith('ufw: PS5 allowed from'))) {
    const m = readMarker(workDir);
    const all = [...new Set([...(m.ufw || []), ...ufwSubnets])];
    try {
      fs.writeFileSync(path.join(workDir, MARKER), JSON.stringify({ ...m, ufw: all, at: new Date().toISOString() }));
    } catch {
      /* not remembered: the check asks again */
    }
  }
  log && log('net', `fix: done (exit ${r.code})`, steps);
  return { ok: r.code === 0 && steps.length > 0 && !steps.some((s) => /could not/.test(s)), steps };
}

async function fix(ctx) {
  const current = await check(ctx);
  if (MAC) return fixMac({ ...ctx, current });
  if (LINUX) return fixLinux({ ...ctx, current });
  return { ok: false, unsupported: true, steps: [] };
}

/** What the fix button's note says on this system, and what it says while waiting (src/components/HelpCenter.tsx). */
const fixHint = MAC
  ? { note: 'macOS asks for your password first.', waiting: 'Waiting for macOS…', declined: 'The macOS password prompt was cancelled, so nothing changed. You can try again any time.' }
  : { note: 'Linux asks for your password first.', waiting: 'Waiting for your password…', declined: 'The password prompt was cancelled, so nothing changed. You can try again any time.' };

module.exports = { check, fix, fixHint, network4, interfaces, _fixLinux: fixLinux, _fixMac: fixMac };
