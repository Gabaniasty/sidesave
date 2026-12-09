/**
 * The browser version for macOS and Linux (scripts/package-browser.py): the app runs in the player's own browser,
 * served by the save engine started from a launcher script, with no desktop shell. The package sets
 * window.__SIDESAVE_PACKAGE__ in ui/sidesave-package.js, which its index.html loads first (the engine's CSP allows no
 * inline script). With it, and only then, this gives the page a small window.sidesave:
 *
 * - version: the package's version (the sidebar line and What's new);
 * - updates: the engine's Content-Security-Policy keeps the page from asking GitHub itself, so the launcher
 *   (packaging/browser/launch.py) asks for this repository's latest release at start and every 3 hours and writes the
 *   answer to ui/sidesave-latest.json; the page reads that file. A newer version shows as "Version … is out" with the
 *   download for this package (state 'failed', kind 'manual'): this version never replaces itself;
 * - netCheck: whether GarlicSaves answers (the engine's own /api/network), and for the rest, what to check by hand on
 *   this system (status 'info'): a page in a browser can't look at the firewall or the Local Network permission. The
 *   Linux fix is fix-network-linux.sh in the package folder, which says what it changes and asks first.
 *
 * No window buttons, log files or support report: those stay desktop-only, and every use of them checks first.
 */
import type { NetCheck, NetVerdict } from './shell';
import type { UpdateStatus } from './updates';

type PackageInfo = { kind: 'browser'; version: string; platform: 'macos' | 'linux'; asset: string };

const RELEASES = 'https://github.com/Gabaniasty/sidesave/releases/latest';
const EVERY = 30 * 60_000; // how often the page reads the launcher's answer again

/** What launch.py writes from GitHub's answer. */
type Latest = { tag?: string; page?: string; assets?: { name: string; url: string }[]; notes?: string; checked?: number };

export function packageInfo(): PackageInfo | null {
  const p = (window as unknown as { __SIDESAVE_PACKAGE__?: PackageInfo }).__SIDESAVE_PACKAGE__;
  return p && p.kind === 'browser' && typeof p.version === 'string' && (p.platform === 'macos' || p.platform === 'linux') ? p : null;
}

/** -1, 0 or 1 as a is older, the same as or newer than b ("1.2.10" > "1.2.9"; a pre-release tag counts as older). */
export function compareVersions(a: string, b: string): number {
  const parse = (v: string) => {
    const [main, pre] = v.replace(/^v/, '').split('-', 2);
    return { n: main.split('.').map((x) => parseInt(x, 10) || 0), pre: pre ?? null };
  };
  const x = parse(a);
  const y = parse(b);
  for (let i = 0; i < Math.max(x.n.length, y.n.length); i++) {
    const d = (x.n[i] ?? 0) - (y.n[i] ?? 0);
    if (d) return d > 0 ? 1 : -1;
  }
  if (x.pre === y.pre) return 0;
  if (x.pre === null) return 1;
  if (y.pre === null) return -1;
  return x.pre > y.pre ? 1 : -1;
}

/** The release notes as plain lines, the way the desktop app shows them. */
function noteLines(body: unknown): string[] {
  if (typeof body !== 'string') return [];
  return body
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-*+]|\d+\.)\s+/, '').replace(/[#*_`>]/g, '').trim())
    .filter((l) => l.length > 2)
    .slice(0, 12);
}

function updates(pkg: PackageInfo) {
  const listeners = new Set<(s: UpdateStatus) => void>();
  const base = { platform: pkg.platform === 'macos' ? 'darwin' : 'linux', package: 'browser' };
  let status: UpdateStatus = { state: 'idle', version: null, ...base };
  let timer: number | undefined;
  const set = (s: UpdateStatus) => {
    status = s;
    listeners.forEach((l) => l(s));
  };

  async function check(manual: boolean) {
    if (manual) set({ ...status, state: 'checking' });
    try {
      const r = await fetch('./sidesave-latest.json', { cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(10_000) });
      if (!r.ok) throw new Error(`no answer from the launcher yet (${r.status})`);
      const j = (await r.json()) as Latest;
      const v = String(j.tag ?? '').replace(/^v/, '');
      if (!/^\d+\.\d+/.test(v) || compareVersions(v, pkg.version) <= 0) {
        set({ state: manual ? 'latest' : 'idle', version: null, ...base });
        return;
      }
      const asset = Array.isArray(j.assets) ? j.assets.find((x) => x?.name === pkg.asset) : undefined;
      set({
        state: 'failed',
        kind: 'manual',
        version: v,
        reason: `This browser version doesn’t update itself. Download the new ${pkg.platform === 'macos' ? 'zip' : 'package'} and put its GTA6Unlocks folder in place of this one; your saves, backups and picks are kept.`,
        manualUrl: asset?.url?.startsWith('https://github.com/') ? asset.url : j.page?.startsWith('https://github.com/') ? j.page : RELEASES,
        notes: noteLines(j.notes),
        ...base,
      });
    } catch {
      // No answer yet (the launcher checks at start; offline; GitHub's rate limit): the next read tries again.
      if (manual || status.state === 'checking') set({ ...status, state: 'idle' });
    }
  }

  return {
    onUpdate(cb: (s: UpdateStatus) => void) {
      listeners.add(cb);
      cb(status);
      if (timer === undefined) {
        timer = window.setInterval(() => void check(false), EVERY);
        window.setTimeout(() => void check(false), 4000); // after the launcher's first look, usually
      }
      return () => void listeners.delete(cb);
    },
    checkForUpdates: () => void check(true),
    manualUpdate: () => void window.open(status.manualUrl ?? RELEASES, '_blank', 'noopener'),
  };
}

const MAC_VERDICTS: NetVerdict[] = [
  {
    id: 'firewall',
    status: 'info',
    title: 'Let the PS5 connect to this Mac',
    detail:
      'The PS5 connects back on TCP 1004-1005 and UDP 1006. If macOS asks whether “Python” may accept incoming network connections, click Allow. Firewall on? System Settings › Network › Firewall › Options: “Block all incoming connections” off, and Python set to allow incoming connections.',
  },
  {
    id: 'localnet',
    status: 'info',
    title: 'Local Network for Terminal (macOS 15 and newer)',
    detail:
      'The browser version runs in Terminal, so macOS asks whether Terminal may find devices on your local network: it needs Allow. Check System Settings › Privacy & Security › Local Network, turn Terminal on, then close the Terminal window and start GTA 6 Unlocks again.',
  },
];

const LINUX_VERDICTS: NetVerdict[] = [
  {
    id: 'ports',
    status: 'info',
    title: 'Ports 1004-1006 for the PS5',
    detail:
      'Linux keeps ports below 1024 for root, and the PS5 connects back on TCP 1004-1005 and UDP 1006. The start script checks this. To allow them, run ./fix-network-linux.sh in the GTA6Unlocks folder: it lists what it changes and asks first (./fix-network-linux.sh --undo takes it back). By hand: sudo sysctl -w net.ipv4.ip_unprivileged_port_start=1004',
  },
  {
    id: 'firewall',
    status: 'info',
    title: 'Firewall (ufw or firewalld)',
    detail:
      'If one is on, it must let the PS5 in on TCP 1004-1005 and UDP 1006. fix-network-linux.sh opens them for your home network only. By hand: sudo ufw allow 1004:1005/tcp and sudo ufw allow 1006/udp, or sudo firewall-cmd --add-port=1004-1005/tcp --add-port=1006/udp.',
  },
];

async function netCheck(pkg: PackageInfo): Promise<NetCheck> {
  const t0 = performance.now();
  let garlic: NetCheck['garlic'] = { ok: false, mode: null, tries: [] };
  let answered = true;
  try {
    const r = await fetch('/api/network', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      credentials: 'same-origin',
      signal: AbortSignal.timeout(60_000),
    });
    const j = await r.json();
    garlic = { ok: !!j?.ok, mode: typeof j?.mode === 'string' ? j.mode : null, tries: [] };
  } catch {
    answered = false;
  }
  const verdict: NetVerdict[] = [
    garlic.ok
      ? { id: 'garlic', status: 'fine', title: 'GarlicSaves answers', detail: 'The save engine reached GarlicSaves.' }
      : {
          id: 'garlic',
          status: 'bad',
          title: answered ? 'GarlicSaves can’t be reached' : 'The save engine didn’t answer',
          detail: answered
            ? 'Check garlicsaves.com opens in this browser. Turn off any VPN, proxy or web filter; GarlicSaves may also be down for a while.'
            : `Is the ${pkg.platform === 'macos' ? 'Terminal window' : 'terminal'} that runs GTA 6 Unlocks still open? Start it again, then check again.`,
        },
    {
      id: 'lan',
      status: 'info',
      title: 'Same home network, no VPN',
      detail:
        'This computer and the PS5 must be on the same home network (not guest, school, college or hotel Wi-Fi, which keep devices apart), with no VPN on the computer. Keep IPv6 on: some PS5s send the save over it.',
    },
    ...(pkg.platform === 'macos' ? MAC_VERDICTS : LINUX_VERDICTS),
  ];
  return {
    at: new Date().toISOString(),
    ms: Math.round(performance.now() - t0),
    garlic,
    dns: { v4: [], v6: [] },
    windows: null,
    platform: pkg.platform === 'macos' ? 'darwin' : 'linux',
    verdict,
  };
}

/** Gives the browser version its window.sidesave; does nothing in the desktop app, in dev and in the demo. */
export function installBrowserShell() {
  const pkg = packageInfo();
  if (!pkg || window.sidesave) return;
  const u = updates(pkg);
  window.sidesave = {
    version: async () => pkg.version,
    onUpdate: u.onUpdate,
    checkForUpdates: u.checkForUpdates,
    manualUpdate: u.manualUpdate,
    restartToUpdate: () => u.manualUpdate(),
    netCheck: () => netCheck(pkg),
  };
}
