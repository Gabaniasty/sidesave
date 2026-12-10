/**
 * Demo mode: answers the engine's API from made-up data, so the app can be tried and
 * filmed without a PS5. Nothing here talks to a console or to GarlicSaves.
 */
import FAKE_OUTFITS from './fakeOutfits.json';
import FAKE_REPAIRS from './fakeRepairs.json';
import FAKE_TELEPORT from './fakeTeleport.json';
import { outfitShare, shareCode } from './outfitShare';
import { loadArt } from './art';
import type { Job, SgState, Slot } from './sg';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ago = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();

const SLOTS: Slot[] = [
  { file: 'sdimg_sce_sdmemory', subtitle: '(Autosave) Story mission 14', size: 1_300_000, sizeLimit: 2_080_000, savedAt: ago(0.2), modified: false, changes: [],
    items: [{ inv: 0, idx: 384, kind: 'bank', value: 412_880, max: 500_000 }, { inv: 0, idx: 390, kind: 'savings', value: 35_000, max: 2_000_000 }, { inv: 0, idx: 12, kind: 'cash', value: 6_420, max: 20_000 }, { inv: 1, idx: 15, kind: 'cash', value: 2_110, max: 20_000 }] },
  { file: 'sdimg_SAVEDATASARC0001', subtitle: 'Story mission 14', size: 1_290_000, sizeLimit: null, savedAt: ago(2), modified: false, changes: [],
    items: [{ inv: 0, idx: 384, kind: 'bank', value: 398_100, max: 500_000 }, { inv: 0, idx: 390, kind: 'savings', value: 35_000, max: 2_000_000 }, { inv: 0, idx: 12, kind: 'cash', value: 3_900, max: 20_000 }, { inv: 1, idx: 15, kind: 'cash', value: 1_650, max: 20_000 }] },
  { file: 'sdimg_SAVEDATASARC0002', subtitle: 'Story mission 14', size: 1_300_000, sizeLimit: null, savedAt: ago(0.1), modified: false, changes: [],
    items: [{ inv: 0, idx: 384, kind: 'bank', value: 412_880, max: 500_000 }, { inv: 0, idx: 390, kind: 'savings', value: 35_000, max: 2_000_000 }, { inv: 0, idx: 12, kind: 'cash', value: 6_420, max: 20_000 }, { inv: 1, idx: 15, kind: 'cash', value: 2_110, max: 20_000 }] },
  { file: 'sdimg_SAVEDATASARC0003', subtitle: 'Story mission 6', size: 980_000, sizeLimit: null, savedAt: ago(80), modified: false, changes: [],
    items: [{ inv: 0, idx: 384, kind: 'bank', value: 88_250, max: 100_000 }, { inv: 0, idx: 12, kind: 'cash', value: 1_210, max: 20_000 }] },
];

/** Engine 1.56.0 decrypts the save the page opens first (and the next likely one); the rest wait until they're picked. */
const LOCKED_AT_COPY = new Set(['sdimg_SAVEDATASARC0001', 'sdimg_SAVEDATASARC0003']);
const waiting = (s: Slot): Slot => ({ file: s.file, size: s.size, sizeLimit: s.sizeLimit, savedAt: s.savedAt, modified: false, changes: [], decrypt: 'waiting' });

const S: SgState = {
  console: null,
  paired: false,
  network: null,
  hasSession: false,
  readyToUpload: false,
  selectionId: 'demo-1',
  slots: [],
  job: null,
  fileCount: 0,
  version: 'demo',
  garlic: { signedIn: false, signin: { status: 'idle', code: null, link: null, expiresIn: null, error: null } },
  backupReady: true,
};

let jobId = 0;
let cryptoFile = '';
/** The demo's edits were locked by /api/prepare-send, so the send-back has nothing left to encrypt (0.4.2). */
let prepared = false;
/** The demo's earlier copies, as the engine lists them (/api/local-history): the newest is the one open. */
const HISTORY = ['20261209-201544', '20261204-183012', '20261128-121907'];
const SENT = new Set(['20261128-121907']);

function runJob(kind: string, steps: [string, number, boolean?][], onDone?: () => void) {
  const job: Job = { id: ++jobId, kind, status: 'running', stage: steps[0][0], progress: null };
  S.job = job;
  void (async () => {
    for (const [stage, ms, counted] of steps) {
      if (S.job !== job) return;
      job.stage = stage;
      job.needPower = stage === 'need_power';
      if (stage === 'encrypting') {
        // GarlicSaves' queue, as the engine reports it in job.crypto (v0.3.0 shows this instead of a fixed 38%).
        const crypto: Record<string, unknown> = {};
        (job as { crypto?: unknown }).crypto = crypto;
        const f = cryptoFile || 'sdimg_SAVEDATASARC0001';
        const t0 = Date.now();
        const el = () => Math.round((Date.now() - t0) / 1000);
        crypto[f] = { op: 'encrypt', service: 'garlic', status: 'sending', elapsed: 0 };
        await wait(1500);
        for (const pos of [3, 2, 1]) {
          if (S.job !== job) return;
          crypto[f] = { op: 'encrypt', service: 'garlic', status: 'queued', position: pos, eta: pos * 40, elapsed: el() };
          await wait(ms / 3);
        }
        crypto[f] = { op: 'encrypt', service: 'garlic', status: 'running', elapsed: el() };
        await wait(1800);
        (job as { crypto?: unknown }).crypto = {};
        continue;
      }
      if (counted) {
        for (let i = 1; i <= 5; i++) {
          job.progress = { files: i, total: 5 };
          await wait(ms / 5);
        }
        job.progress = null;
      } else await wait(ms);
    }
    if (S.job !== job) return;
    job.status = 'done';
    onDone?.();
  })();
}

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

/**
 * The owner's demo panel (DemoPanel): put the pretend engine straight into a stage, so any screen can be opened
 * without clicking through the steps before it.
 *  fresh   nothing done yet         setup   PS5 found, signed in, paired
 *  copied  saves copied over        edited  a save edited and ready to send
 */
export function demoStage(stage: 'fresh' | 'setup' | 'copied' | 'edited') {
  S.job = null;
  S.readyToUpload = false;
  prepared = false;
  const setUp = stage !== 'fresh';
  S.console = setUp ? { host: '192.168.1.42', name: 'PS5', hostId: 'A1B2C3D4E5F6', firmware: '14230000', sameSubnet: true } : null;
  S.network = setUp ? { ok: true } : null;
  S.paired = setUp;
  S.garlic = setUp
    ? { signedIn: true, username: 'demo-player', signin: { status: 'idle', code: null, link: null, expiresIn: null, error: null } }
    : { signedIn: false, signin: { status: 'idle', code: null, link: null, expiresIn: null, error: null } };
  const copied = stage === 'copied' || stage === 'edited';
  S.hasSession = copied;
  S.snapshot = copied ? { date: HISTORY[0], sent: false, older: false } : undefined;
  S.slots = copied ? clone(SLOTS) : [];
  S.fileCount = copied ? 11 : 0;
  if (stage === 'edited' && S.slots[0]) {
    S.slots[0].modified = true;
    S.readyToUpload = true;
  }
  return S.slots[0]?.file ?? null;
}

export async function fakeApi(path: string, body?: any): Promise<unknown> {
  await wait(120);
  const [p, qs] = path.split('?');
  const file = new URLSearchParams(qs).get('file') ?? '';

  switch (p) {
    case '/api/state':
      return clone(S);
    case '/api/network':
      S.network = { ok: true };
      return clone(S);
    case '/api/discover':
      await wait(1200);
      return { consoles: [{ host: '192.168.1.42', name: 'PS5', hostId: 'A1B2C3D4E5F6', firmware: '14230000' }] };
    case '/api/console':
      S.console = { host: body.host, name: 'PS5', hostId: 'A1B2C3D4E5F6', firmware: '14230000', sameSubnet: true };
      S.network = { ok: true };
      return clone(S);
    case '/api/signin':
      S.garlic!.signin = { status: 'waiting', code: 'K7Q4MX', link: 'https://example.invalid/garlicsaves-sign-in', expiresIn: 600, error: null };
      setTimeout(() => {
        S.garlic!.signedIn = true;
        S.garlic!.username = 'demo-player';
        S.garlic!.signin = { status: 'idle', code: null, link: null, expiresIn: null, error: null };
      }, 4500);
      return clone(S.garlic);
    case '/api/pair/forget':
      S.paired = false;
      return clone(S);
    case '/api/signout':
      S.garlic!.signedIn = false;
      S.garlic!.username = undefined;
      S.garlic!.signin = { status: 'idle', code: null, link: null, expiresIn: null, error: null };
      return clone(S.garlic);
    case '/api/signin/cancel':
      S.garlic!.signin.status = 'idle';
      return clone(S.garlic);
    case '/api/pair':
      runJob('pair', [['pair_waiting_console', 3500], ['pair_reading', 900], ['paired', 300]], () => (S.paired = true));
      return clone(S);
    case '/api/download':
      runJob('download', [['connecting', 1000], ['need_power', 3500], ['reading_list', 800], ['downloading', 2000, true], ['decrypting', 1500], ['ready', 300]], () => {
        S.slots = clone(SLOTS).map((s) => (LOCKED_AT_COPY.has(s.file) ? waiting(s) : s));
        S.hasSession = true;
        S.fileCount = 11;
      });
      return clone(S);
    case '/api/patch': {
      const slot = S.slots.find((s) => s.file === body.slot);
      cryptoFile = body?.slot ?? '';
      // engine 1.56.0: saving edits no longer encrypts; the send-back does, once
      runJob('patch', [['patching', 1200], ['ready_to_upload', 200]], () => {
        if (slot) {
          slot.modified = true;
          slot.changes = summarise(body);
        }
        S.readyToUpload = true;
      });
      return clone(S);
    }
    case '/api/recover-slot': {
      // A ready-made save going into one of the demo's saves: the engine's recover job (check, lock, import).
      const slot = S.slots.find((s) => s.file === body.file);
      if (!slot) throw Object.assign(new Error('bad_slot'), { code: 'bad_slot' });
      if (body.selectionId !== S.selectionId) throw Object.assign(new Error('selection_changed'), { code: 'selection_changed' });
      cryptoFile = body.file;
      runJob('recover', [['recover_check', 900], ['ready_to_upload', 200]], () => {
        slot.modified = true;
        (slot as { recovered?: boolean }).recovered = true;
        slot.subtitle = 'The End of the Road';
        slot.savedAt = new Date().toISOString();
        S.selectionId = 'demo-' + Date.now();
        S.readyToUpload = true;
      });
      return { job: clone(S.job) };
    }
    case '/api/prepare-send': {
      // 0.4.2: lock (encrypt) the edits before the player deletes the PS5 save. With the demo's GarlicSaves switched to
      // down it fails as the engine does, before anything on the PS5 is touched.
      if (!S.readyToUpload) throw Object.assign(new Error('nothing_to_upload'), { code: 'nothing_to_upload' });
      cryptoFile = S.slots.find((s) => s.modified)?.file ?? '';
      const { demoGarlicNow } = await import('./garlicStatus');
      if (demoGarlicNow() === 'down') {
        const job: Job = { id: ++jobId, kind: 'prepare', status: 'running', stage: 'encrypting', progress: null };
        S.job = job;
        setTimeout(() => S.job === job && Object.assign(job, { status: 'error', error: { code: 'garlic_unreachable', detail: 'demo' } }), 1800);
        return { job: clone(job) };
      }
      const todo = S.slots.some((s) => s.modified) && !prepared;
      runJob('prepare', todo ? [['encrypting', 4500], ['preparing', 300]] : [['preparing', 400]], () => (prepared = true));
      return { job: clone(S.job) };
    }
    case '/api/local-history':
      return { sessions: S.console ? HISTORY : [], recoveries: [], sent: HISTORY.filter((h) => SENT.has(h)) };
    case '/api/open-history': {
      if (!HISTORY.includes(body?.session)) throw Object.assign(new Error('bad_slot'), { code: 'bad_slot' });
      S.hasSession = true;
      S.slots = clone(SLOTS);
      S.fileCount = 11;
      S.readyToUpload = false;
      S.selectionId = 'demo-' + body.session;
      S.snapshot = { date: body.session, sent: SENT.has(body.session), older: body.session !== HISTORY[0] };
      prepared = false;
      return clone(S);
    }
    case '/api/upload':
      cryptoFile = S.slots.find((s) => s.modified)?.file ?? '';
      runJob('upload', [...(prepared ? [] : ([['encrypting', 6000]] as [string, number][])), ['importing', 600], ['preparing', 900], ['waiting_console', 3500], ['console_connected', 800], ['transferring', 2000, true], ['uploaded', 200]], () => {
        S.readyToUpload = false;
        prepared = false;
        SENT.add(HISTORY[0]);
      });
      return clone(S);
    case '/api/restore':
      prepared = false;
      for (const s of S.slots) {
        s.modified = false;
        s.changes = [];
      }
      S.readyToUpload = true;
      return clone(S);
    case '/api/decrypt-slot': {
      const i = S.slots.findIndex((s) => s.file === body?.file);
      if (i < 0) throw Object.assign(new Error('bad_slot'), { code: 'bad_slot' });
      if (body.selectionId !== S.selectionId) throw Object.assign(new Error('selection_changed'), { code: 'selection_changed' });
      if (S.slots[i].decrypt) {
        S.slots[i].decrypt = 'queued';
        S.slots[i].decryptError = null;
        setTimeout(() => S.slots[i]?.decrypt && (S.slots[i].decrypt = 'running'), 700);
        setTimeout(() => {
          const full = SLOTS.find((s) => s.file === body.file);
          if (full && S.slots[i]?.file === full.file) S.slots[i] = clone(full);
        }, 3200);
      }
      return clone(S);
    }
    case '/api/key-check':
      return { ready: true, why: null, seconds: null };
    case '/api/models3d':
      return { feature: 'models3d', assets: { base: 'https://savegarage.dev/assets3d/', default: 'https://savegarage.dev/assets3d/' } };
    case '/api/outfit-art':
      return { items: {} };
    case '/api/cancel':
      S.job = null;
      return clone(S);
    case '/api/slot':
      return fakeSlot();
    case '/api/garage':
      return fakeGarage(file);
    case '/api/outfit-editor':
      return (await import('./fakeOutfitEditor.json')).default;
    case '/api/outfit-editor/import': {
      // the engine reads codes and files as Save Garage's page reader does (outfitshare.py / outfitshare.js)
      const S = outfitShare();
      const b = (body ?? {}) as { code?: string; file?: string };
      try {
        return { outfits: b.code != null ? [S!.decode(b.code)] : S!.parseFile(b.file ?? '') };
      } catch (e) {
        return { refused: shareCode(e), detail: (e as { detail?: string }).detail ?? null };
      }
    }
    case '/api/outfit-editor/check':
      return fakeOutfitCheck(body);
    case '/api/equip':
      // Wearing now's Take off lookup: the engine's preview of clearing one worn mark (equip.py, nothing written)
      return { item: { name: 'demo' }, preview: [{ what: 'equip', from: 'worn', to: 'off' }] };
    case '/api/garage/share': {
      // the engine's share of the story-complete preset's '72 Tulip (vehicleshare.py, 1.56.0), for every demo car
      const vs = (await import('./fakeVehicleShare.json')).default;
      return vs.share;
    }
    case '/api/garage/import': {
      const vs = (await import('./fakeVehicleShare.json')).default;
      const b = (body ?? {}) as { code?: string; text?: string; car?: unknown; target?: { spot?: string; replace?: string; plate?: string } };
      if (b.code != null && !/SGV\s*1\s*-/i.test(b.code)) return { refused: /SG\s*1\s*-[LJ]/i.test(b.code) ? 'share_outfit_code' : 'share_not_code', detail: null };
      const t = b.target;
      const trial = t ? { log: [{ what: 'garage', step: 'shared', label: `Shared car added: ${vs.import.check.label}${t.plate ? `, plate ${t.plate}` : ''}` }] } : null;
      return { cars: [{ ...vs.import, trial, sent: {}, experimental: true, tested: true }] };
    }
    case '/api/garage/partswap': {
      // the engine's parts-from-other-cars lists for the '72 Tulip and its best donor, the Stanier G2 (1.56.0)
      const ps = (await import('./fakePartSwap.json')).default;
      const q = new URLSearchParams(qs);
      const own = q.get('model') === ps.info.model;
      if (q.get('donor')) return { ...ps.info, donors: own ? ps.info.donors : [], donor: q.get('donor'), parts: own && q.get('donor') === ps.donor ? ps.parts : [], unsupported: [] };
      return own ? ps.info : { ...ps.info, model: q.get('model'), slots: [], donors: [] };
    }
    case '/api/garage/mods':
      return { experimental: true, tested: false, note: '', slots: [], models: {}, names: {}, groups: {} };
    case '/api/items/catalog':
      return FAKE_CATALOG;
    case '/api/items':
      return fakeItems();
    case '/api/world':
      return FAKE_WORLD;
    case '/api/completion':
      return FAKE_COMPLETION;
    case '/api/preview':
      return { ok: true, overall: { percent: 100 }, lines: FAKE_COMPLETION.checklist.lines.map((l) => ({ ...l, value: l.of, percent: 100, done: true })) };
    case '/api/trophies':
      return FAKE_TROPHIES;
    case '/api/stunt-edits':
      return { edits: [{ group: '$0x085ee24c', row: 12, base: 1, qual: 0, owner: 0, value: '20', newValue: 50, label: 'Stunt jumps found' }] };
    case '/api/savedata':
      return fakeSavedata(file, new URLSearchParams(qs));
  }
  throw Object.assign(new Error('not_in_demo'), { code: 'not_in_demo' });
}

function summarise(body: any) {
  const out: Slot['changes'] = [];
  for (const m of body.money ?? []) out.push({ kind: 'money', label: 'Money', from: m.value, to: m.newValue });
  for (const a of body.garage?.add ?? []) out.push({ kind: 'garage', label: 'Car added', from: '', to: a.model });
  for (const i of body.items?.add ?? []) out.push({ kind: 'items', label: 'Item added', from: '', to: i.item });
  if (body.world && Object.keys(body.world).length) out.push({ kind: 'world', label: 'Character', from: '', to: 'changed' });
  if (body.completion && Object.keys(body.completion).length) out.push({ kind: 'completion', label: 'Completion', from: '', to: 'changed' });
  return out;
}

// ---------------------------------------------------------------- fake data

const FAKE_POS: Record<string, [number, number, number]> = {
  sdimg_sce_sdmemory: [-4620.32, -3310.24, 3.25],
  sdimg_SAVEDATASARC0001: [-3120.5, -1888.1, 12.4],
  sdimg_SAVEDATASARC0002: [-4620.32, -3310.24, 3.25],
  sdimg_SAVEDATASARC0003: [-512.9, 1204.6, 34.8],
};

function fakeSavedata(file: string, qp: URLSearchParams) {
  const section = qp.get('section');
  if (!section)
    return {
      sections: [
        { hash: 'e528fe31', name: 'PlayerPed', bytes: 235, readOnly: null, risky: false },
        { hash: 'ec2a7ce9', name: 'ScriptInitialSpawn', bytes: 331, readOnly: null, risky: false },
        { hash: '765fb4e3', name: 'SimpleVariables', bytes: 305, readOnly: null, risky: false },
        { hash: '7e56d644', name: 'Vehicles', bytes: 49510, readOnly: 'vehicle records are protected by a checksum', risky: false },
        { hash: '22a87829', name: 'PlayerCharacter', bytes: 718, readOnly: null, risky: true },
      ],
    };
  const path = JSON.parse(qp.get('path') ?? '[]') as string[];
  if (section === 'e528fe31' && path[path.length - 1] === '$0x0c928991') {
    const [x, y, z] = FAKE_POS[file] ?? [0, 0, 0];
    return { section, path, total: 3, offset: 0, readOnly: null, risky: false, items: [
      { key: '$x', label: '$x', kind: 'float', raw: x.toFixed(6) },
      { key: '$y', label: '$y', kind: 'float', raw: y.toFixed(6) },
      { key: '$z', label: '$z', kind: 'float', raw: z.toFixed(6) },
    ] };
  }
  if (section === '765fb4e3' && path.length === 2)
    return { section, path, total: 3, offset: 0, readOnly: null, risky: false, items: [
      { key: '$0xc8893d05', label: 'ClockHours', kind: 'int', raw: '21' },
      { key: '$0xa3808255', label: 'moneyCheated', kind: 'int', raw: '1' },
      { key: '$0x9ebbbabf', label: 'ClockYear', kind: 'int', raw: '2019' },
    ] };
  if (section === 'e528fe31' && path.length < 2)
    return { section, path, total: 1, offset: 0, readOnly: null, risky: false, items: [{ key: path.length ? '$0xe528fe31' : '$0x7a47cb05', label: path.length ? 'PlayerPed' : 'CodeSaveBlock', kind: 'object', count: path.length ? 4 : 1 }] };
  if (section === 'e528fe31')
    return { section, path, total: 4, offset: 0, readOnly: null, risky: false, items: [
      { key: '$0x0c928991', label: 'Position', kind: 'object', count: 3 },
      { key: '$0x0834e1d0', label: 'fHealth', kind: 'float', raw: '149.000000' },
      { key: '$0x4802abf7', label: 'fMaxHealth', kind: 'float', raw: '100.000000', readOnly: 'the game keeps maximum health at 100 in every save' },
      { key: '$0x2b1468f0', label: '$0x2b1468f0', kind: 'bool', raw: 'true' },
    ] };
  return { section, path, total: 2, offset: 0, readOnly: null, risky: false, items: [
    { key: '$0xebc4f380', label: 'LastWeatherInterp', kind: 'float', raw: '0.000000' },
    { key: '$0x353ff1e9', label: 'LastWeatherNext', kind: 'int', raw: '0' },
  ] };
}

async function fakeSlot() {
  const art = await loadArt();
  const guns = Object.entries(art.weapons).slice(0, 30).map(([name, p], i) => ({ id: (0x5ea6e528 + i).toString(16), name, label: p[0], kind: name.split('_')[1] ?? 'weapon', rows: 3 }));
  const ch = (key: string, name: string, owned: number) => ({ key, name, problem: null, items: 1060, itemsFree: 3000, owned: guns.slice(0, owned), offered: guns.slice(owned, 24), left: [], experimental: guns.slice(24, 28), copyable: guns.slice(28, 30).map((g) => ({ ...g, experimental: true, from: 'jason', fromName: 'Jason' })) });
  return {
    // standout weapons: the engine's real list for the story-complete preset (1.56.0), plus one that needs its gun
    guns: { characters: [ch('lucia', 'Lucia', 5), ch('jason', 'Jason', 3)], itemMax: 4422, standout: {"active":"lucia","problem":null,"owned":42,"weapons":[{"id":"5a297b68","label":"Brainwasher 1922","gun":"63701876","gunLabel":"Duke 1922","name":"weaponspec_pistol_service_default","state":"ready","ps5Tested":false,"story":false,"needs":[]},{"id":"24708d4a","label":"Cargo H&L .38","gun":"b0942fb7","gunLabel":"Hawk & Little .38","name":"weaponspec_revolver_civilian_default","state":"ready","ps5Tested":false,"story":false,"needs":[]},{"id":"62dd0d81","label":"Cold War 556","gun":"298d4e30","gunLabel":"Duke 556","name":"weaponspec_autorifle_carbine_default","state":"ready","ps5Tested":false,"story":false,"needs":[]},{"id":"51d3a2e9","label":"Convict Kalinga .50","gun":"29eb8ae0","gunLabel":"Fairview Kalinga .50","name":"weaponspec_pistol_fiftycal_default","state":"ready","ps5Tested":false,"story":false,"needs":[]},{"id":"5e50e4e2","label":"Copperheads W-14","gun":"77080f3e","gunLabel":"Wortham W-14","name":"weaponspec_tacrifle_hunting_default","state":"ready","ps5Tested":false,"story":false,"needs":[]},{"id":"b8c92e0f","label":"Cursed Knife","gun":"8d6185fc","gunLabel":"Bushcraft Knife","name":"weaponspec_melee_knife_fixed","state":"ready","ps5Tested":false,"story":false,"needs":[]},{"id":"a8151ff9","label":"Deadringer 1922","gun":"63701876","gunLabel":"Duke 1922","name":"weaponspec_pistol_service_default","state":"ready","ps5Tested":false,"story":false,"needs":[]},{"id":"11a1b24a","label":"Dirty Drifter","gun":"3a7f4de1","gunLabel":"Shrewsbury Drifter","name":"weaponspec_shotgun_sbs_default","state":"ready","ps5Tested":false,"story":false,"needs":[]},{"id":"c40f3ec4","label":"Double Cross Vatra","gun":"5ea6e528","gunLabel":"BZI Vatra","name":"weaponspec_smg_heavy_default","state":"ready","ps5Tested":false,"story":false,"needs":[]},{"id":"73196453","label":"FIB SM-69","gun":"3db03763","gunLabel":"Shrewsbury SM-69","name":"weaponspec_sniper_hunter_default","state":"ready","ps5Tested":false,"story":false,"needs":[]},{"id":"f80bfc1e","label":"IAA SMS-01","gun":"c4e9d4ed","gunLabel":"Shrewsbury SMS-01","name":null,"state":"ready","ps5Tested":false,"story":false,"needs":[]},{"id":"e96513dc","label":"Internal Affairs FF-SR","gun":"2f824957","gunLabel":"Fairview FF-SR","name":null,"state":"ready","ps5Tested":false,"story":false,"needs":[]},{"id":"555e2464","label":"Little Friend W-10","gun":"241c85a2","gunLabel":"Wortham W-10","name":"weaponspec_smg_micro_default","state":"ready","ps5Tested":true,"story":false,"needs":[]},{"id":"b45b016e","label":"Lyle's H&L .38","gun":"b0942fb7","gunLabel":"Hawk & Little .38","name":"weaponspec_revolver_civilian_default","state":"ready","ps5Tested":true,"story":false,"needs":[]},{"id":"ffb3151d","label":"Marabunta Grande Type 9","gun":"817f229b","gunLabel":"Zhang Wu Type 9","name":"weaponspec_smg_machine_default","state":"ready","ps5Tested":false,"story":false,"needs":[]},{"id":"017f9fed","label":"Martha's 1922","gun":"63701876","gunLabel":"Duke 1922","name":"weaponspec_pistol_service_default","state":"ready","ps5Tested":false,"story":false,"needs":[]},{"id":"95ce7b6c","label":"Money Bag 1922","gun":"63701876","gunLabel":"Duke 1922","name":"weaponspec_pistol_service_default","state":"ready","ps5Tested":false,"story":false,"needs":[]},{"id":"dbcadd80","label":"Redneck W-22","gun":"5694b416","gunLabel":"Wortham W-22","name":"weaponspec_tacrifle_sporting_default","state":"ready","ps5Tested":false,"story":false,"needs":[]},{"id":"e60b1c1f","label":"Russo's 1922","gun":"63701876","gunLabel":"Duke 1922","name":"weaponspec_pistol_service_default","state":"ready","ps5Tested":false,"story":false,"needs":[]},{"id":"1eac0ce3","label":"San4San Gorse 425","gun":"73c0e6bd","gunLabel":"Fortune & Son Gorse 425","name":"weaponspec_shotgun_pumpaction_short","state":"ready","ps5Tested":false,"story":false,"needs":[]},{"id":"8d73e454","label":"Shark Knife","gun":"ec26da4a","gunLabel":"Diving Knife","name":"weaponspec_melee_knife_diver","state":"ready","ps5Tested":false,"story":false,"needs":[]},{"id":"6e8770ba","label":"Soldier's Combat Knife","gun":"4969611c","gunLabel":"Combat Knife","name":null,"state":"ready","ps5Tested":false,"story":false,"needs":[]},{"id":"0eb9aede","label":"Stoner K17 MCD","gun":"58a6daa2","gunLabel":"Klose K17 MCD","name":null,"state":"ready","ps5Tested":false,"story":false,"needs":[]},{"id":"4b76ed28","label":"Zodiac Nipper .38","gun":"a0f6d6a7","gunLabel":"Scorpio Nipper .38","name":"weaponspec_pistol_civilian_default","state":"ready","ps5Tested":false,"story":false,"needs":[]},{"id":"0f0f0f0f","label":"Demo Kalinga .50","gun":"29eb8ae0","gunLabel":"Fairview Kalinga .50","name":"weaponspec_pistol_fiftycal_default","state":"needs_gun","ps5Tested":false,"story":true,"needs":["jason"]}]} },
    missingAmmo: {
      characters: ['lucia', 'jason'].map((key) => ({ key, name: key === 'lucia' ? 'Lucia' : 'Jason', problem: null, missing: [
        { id: '0fbfda6f', type: 'sporting', label: 'Small game rifle ammo', full: 200 },
        { id: '64356159', type: 'mg', label: 'Machine gun ammo', full: 500 },
      ] })),
    },
    consumables: {
      characters: ['lucia', 'jason'].map((key) => ({ key, name: key === 'lucia' ? 'Lucia' : 'Jason', problem: null, consumables: [
        { id: '11b52f05', key: 'adrenaline', label: 'Adrenaline', value: 1, max: 3, state: 'raise' },
        { id: '2d06662e', key: 'zombix', label: 'Zombix', value: 0, max: 5, state: 'add' },
        { id: '3c9c3511', key: 'cigarettes', label: 'Cigarettes', value: 12, max: 40, state: 'raise' },
        { id: '2c9435b6', key: 'cigars', label: 'Macizo Cigar', value: 3, max: 3, state: 'full' },
      ] })),
    },
    ammo: [
      { inv: 0, idx: 120, type: 'rifle', label: 'Assault rifle ammo', value: 84, full: 300, max: 300 },
      { inv: 0, idx: 121, type: 'pistol', label: 'Pistol ammo', value: 40, full: 250, max: 250 },
      { inv: 1, idx: 140, type: 'shotgun', label: 'Shotgun ammo', value: 12, full: 80, max: 80 },
    ],
  };
}

/** The Outfit editor's check, as the engine words it for what demo mode can tell: the worn slot is refused, a piece worn
 *  in a way not seen on it is flagged unknown_state (allowed with acknowledgeUnverified). */
async function fakeOutfitCheck(body: { edit?: Record<string, { slots: Record<string, { kits: [string, string][] } | null>; acknowledgeUnverified?: boolean }> }) {
  const oe = (await import('./fakeOutfitEditor.json')).default as unknown as { characters: { key: string; current: { slot: string }; shown: Record<string, string[]>; modelStates: Record<string, string> }[] };
  const problems: Record<string, Record<string, string[]>> = {};
  const pieces: Record<string, Record<string, Record<string, string[]>>> = {};
  for (const [who, e] of Object.entries(body?.edit ?? {})) {
    const c = oe.characters.find((x) => x.key === who);
    if (!c) continue;
    for (const [slot, t] of Object.entries(e.slots)) {
      const per: Record<string, string[]> = {};
      for (const [g, st] of t?.kits ?? []) per[g] = (c.shown[g] ?? []).includes(st) || c.modelStates[g] === st ? [] : ['unknown_state'];
      (pieces[who] ??= {})[slot] = per;
      if (slot === c.current.slot) return { refused: 'slot_worn', detail: null, field: `${who}:${slot}`, pieces };
      (problems[who] ??= {})[slot] = Object.values(per).some((x) => x.length) ? ['unknown_state'] : [];
    }
  }
  return { problems, preview: [], pieces };
}

async function fakeGarage(file: string) {
  const art = await loadArt();
  const all = Object.entries(art.vehicles);
  const classes = ['Sports', 'Super', 'Muscle', 'Sedan', 'SUV', 'Off-road', 'Motorcycle', 'Aircraft', 'Boat'];
  const catalogue = all.map(([model, p], i) => {
    const cls = /police|swat|army|tank|rhino|heli|jet|boat|tow/i.test(p[0]) ? 'Special' : classes[i % 7];
    return { model, name: model, label: p[0], class: cls, tag: cls === 'Special' ? 'garage_unseen' : 'garage_seen', seen: i % 3 === 0, edition: false, owned: i < 3, donor: i % 2 === 0 ? { source: 'demo' } : null };
  });
  // a few real catalogue models the engine has no picture of, so demo mode shows the placeholder cards too
  const nopic: [string, string, string, string][] = [
    ['00e83c17', 'hermes', "'50 Hermes", 'Muscle Cars'], ['34cfa6fa', 'schutzen', 'Schutzen', 'Coupes'], ['0535315e', 'pulsebike', 'Pulsebike', 'Bikes'],
    ['615872f5', 'parkland', "'71 Parkland", 'Sedans'], ['7074f39d', 'bulldozer', 'Bulldozer', 'Industrial'], ['2ea68690', 'rhino', 'Rhino Tank', 'Military'],
    ['aae49679', 'crake', 'Crake', 'Aircraft'], ['68874308', 'cretacean', 'Cretacean', 'Watercraft'],
  ];
  for (const [model, name, label, cls] of nopic) {
    const seen = ['Muscle Cars', 'Coupes', 'Bikes', 'Sedans'].includes(cls);
    catalogue.push({ model, name, label, class: cls, tag: seen ? 'garage_seen' : 'garage_unseen', seen: false, edition: false, owned: false, donor: null });
  }
  const owned = catalogue.slice(0, 3);
  // real cars of the story-complete preset with their mods, and the engine's mod slots for their models (1.56.0)
  const real = (await import('./fakeGarageMods.json')).default as { vehicles: Record<string, unknown>[]; mods: unknown; standouts: unknown[]; standoutModels: { model: string; name: string; label: string; class: string; tag: string }[]; callModels: Record<string, unknown>[]; slotCars: { model: string; name: string; label: string; class: string }[]; slotDefault: string | null; crashWarnText: string | null };
  const have = new Set(catalogue.map((c) => c.model));
  for (const m of real.standoutModels) if (!have.has(m.model)) catalogue.push({ ...m, seen: false, edition: false, owned: false, donor: null });
  // the aircraft and military vehicles a call can bring, and the road cars it can park as (engine catalogue, 1.56.0)
  for (const m of real.callModels as { model: string }[]) if (!have.has(m.model)) catalogue.push({ ...(m as object), seen: false, edition: false, owned: false, donor: null } as never);
  const slotCars = new Set(real.slotCars.map((m) => m.model));
  for (const c of catalogue as { model: string; slotCar?: boolean }[]) if (slotCars.has(c.model)) c.slotCar = true;
  for (const m of real.slotCars) if (!catalogue.some((c) => c.model === m.model)) catalogue.push({ ...m, tag: 'standout_base', slotCar: true, seen: false, edition: false, owned: false, donor: null } as never);
  let spot = 3;
  // a parked police '19 Buffalo, as the engine reads one added with the police look (LIGHTS AND SIREN, POLICE SPEC)
  const pol = (await import('./fakePolice.json')).default;
  return {
    vehicles: [
      ...owned.map((c, i) => ({ model: c.model, label: c.label, where: 'garage', property: 'g1', spot: i, spotId: `g1:${i}`, record: 'game', key: `k${i}`, plate: i === 0 ? 'EN4  76T' : null, plateEdit: i === 0, plateWhy: i === 0 ? null : 'not_parked', guid: (0x1000 + i).toString(16).padStart(16, '0'), tagged: i === 1, untagEdit: i === 1, upgradeEdit: i === 0, upgrades: i === 0 ? { installed: [], canAdd: ['turbo', 'transmission', 'nitrous'], blocked: [] } : null, modEdit: false, modWhy: 'no_slots' })),
      ...real.vehicles.map((v) => (v.where === 'garage' ? { ...v, property: 'g1', spot: spot++, plate: null, plateEdit: false, plateWhy: 'layout' } : { ...v, plate: null, plateEdit: false })),
      { ...pol.car, property: 'g1', spot: spot++, plate: null, plateEdit: false, plateWhy: 'layout' },
    ],
    sirens: pol.sirens,
    mods: real.mods,
    standouts: real.standouts,
    slotDefault: real.slotDefault,
    crashWarnText: real.crashWarnText,
    untag: { count: 1, experimental: true, tested: false },
    spots: Array.from({ length: 10 }, (_, i) => ({ id: `g1:${i}`, property: 'g1', label: 'Little Havana garage', garage: 'garage_10', ambient: false, index: i, free: i >= 7, experimental: false })),
    freeSpots: 3,
    properties: [
      { id: 'g1', kind: 'garage', label: 'Little Havana garage', name: 'garage_10', owned: true, experimental: false, garages: 1 },
      { id: 'g2', kind: 'garage', label: 'Downtown garage', name: 'garage_06', owned: false, experimental: false, garages: 1 },
      { id: 'g3', kind: 'garage', label: 'Port garage', name: 'garage_04', owned: false, experimental: false, garages: 1 },
    ],
    catalogue,
    maxVehicles: 40,
    sizeLimit: file === 'sdimg_sce_sdmemory' ? 2_080_000 : null,
    problem: null,
  };
}

// Real catalogue garments and outfits (engine itemcatalog.py / outfitdata.py, 1.56.0), each with a picture in Save
// Garage's thumbnails, so demo mode shows the real garment pictures. [id, category, game text, internal name]
const DEMO_GARMENTS = {"jason":[["0100faef","bottoms","","garment_s01_pantstrack_mr1_005_006"],["01b8f8cf","bottoms","","garment_s01_pantstrack_mr1_014_003"],["0211d64c","bottoms","","garment_s01_shortsboard_mr1_003_002"],["02202800","bottoms","","garment_s01_shortsswim_mr1_010_007"],["020ebcbf","glasses","","garment_s01_shadessquare_mr1_004_042"],["0225c215","glasses","","garment_s01_shadeswrap_mr1_000_009"],["054d9666","glasses","","garment_s01_shadesaviators_mr1_002_002"],["063f058e","glasses","","garment_s01_shadesaviators_mr1_006_002"],["02b7f402","hats","","garment_s01_hatbucket_mr1_005_008"],["03800c02","hats","","garment_s01_hatcapcasual_mr1_001_037"],["06df1abc","hats","","garment_s01_hatcapcasual_mr1_001_047"],["0ca46b36","hats","","garment_s01_hatcapcasual_mr1_009_010"],["1f1e3ca3","jewellery","","garment_s01_necklacechain_mr1_008_003"],["24b8a213","jewellery","","garment_s01_braceletbangle_mr1_002_003"],["36f94694","jewellery","","garment_s01_braceletbangle_mr1_002_004"],["3ca00518","jewellery","","garment_s01_watchcrowex_mr1_002_001"],["00663c84","shoes","","garment_s01_sockssports_mr1_000_003"],["00a7773d","shoes","","garment_s01_shoessneakers_mr1_050_006"],["0119a2f3","shoes","","garment_s01_bootslogger_mr1_000_007"],["0284d4c7","shoes","","garment_s01_bootstactical_mr1_000_002"],["00233eb5","tops","","garment_s01_tshirtcrewneck_mr1_012_099"],["00cf3d69","tops","","garment_s01_sweatshirtcrewneck_mr1_004_033"],["01054c8c","tops","","garment_s01_shirtcasual_mr1_017_016"],["01400238","tops","","garment_s01_sweatshirtcrewneck_mr1_003_017"],["64d617b9","underwear","","garment_s01_undiesswimming_mr1_000_003"],["71a6b15a","underwear","","garment_s01_undiesswimming_mr1_000_002"],["8211522f","underwear","","garment_s01_undiesswimming_mr1_000_001"]],"lucia":[["00897030","bottoms","","garment_s01_basebottomssports_fr1_005_008"],["00aa9854","bottoms","","garment_s01_skirttube_fr1_000_001"],["0161ca1e","bottoms","","garment_s01_pantsjeans_fr1_047_003"],["01c54f24","bottoms","","garment_s01_pantstrack_fr1_005_008"],["01392584","glasses","","garment_s01_shadessquare_fr1_007_001"],["06b222e8","glasses","","garment_s01_shadeswrap_fr1_000_011"],["09917ffc","glasses","","garment_s01_shadesrectangle_fr1_000_004"],["0ba6b013","glasses","","garment_s01_specsrectangle_fr1_006_002"],["00da247c","hats","","garment_s01_hatbucket_fr1_005_009"],["01e19206","hats","","garment_s01_hatcapcasual_fr1_001_050"],["02329f04","hats","","garment_s01_hatcapcasual_fr1_001_044"],["06ce9b27","hats","","garment_s01_hatbucket_fr1_007_003"],["02693b83","jewellery","","garment_s01_braceletbangle_fr1_009_002"],["058d22f6","jewellery","","garment_s01_necklacechain_fr1_015_002"],["0767b679","jewellery","","garment_s01_necklacechain_fr1_012_001"],["0f864f0d","jewellery","","garment_s01_watchcrowex_fr1_000_003"],["0099f1ef","shoes","","garment_s01_shoessneakers_fr1_057_020"],["00a7efcf","shoes","","garment_s01_shoessneakers_fr1_057_008"],["01627bee","shoes","","garment_s01_shoessandals_fr1_012_005"],["01732501","shoes","","garment_s01_shoesflipflops_fr1_002_003"],["004a0f51","tops","","garment_s01_tanktopsports_fr1_001_011"],["006fcbca","tops","","garment_s01_jacketbomber_fr1_003_009"],["00eb36e5","tops","","garment_s01_hoodiepullover_fr1_011_010"],["011ebbef","tops","","garment_s01_hoodiezip_fr1_004_008"],["008ef27d","underwear","","garment_s01_brasports_fr1_006_007"],["01338471","underwear","","garment_s01_brabikini_fr1_016_001"],["018d43c4","underwear","","garment_s01_swimsuitsport_fr1_004_002"],["01e2019e","underwear","","garment_s01_brasports_fr1_000_003"]]};
const DEMO_TYPES = {"basebottomssports":"Base bottoms sports","bootslogger":"Boots logger","bootstactical":"Boots tactical","brabikini":"Bra bikini","braceletbangle":"Bracelet bangle","brasports":"Bra sports","hatbucket":"Hat bucket","hatcapcasual":"Hat cap casual","hoodiepullover":"Hoodie pullover","hoodiezip":"Hoodie zip","jacketbomber":"Jacket bomber","necklacechain":"Necklace chain","pantsjeans":"Pants jeans","pantstrack":"Pants track","shadesaviators":"Shades aviators","shadesrectangle":"Shades rectangle","shadessquare":"Shades square","shadeswrap":"Shades wrap","shirtcasual":"Shirt casual","shoesflipflops":"Shoes flip-flops","shoessandals":"Shoes sandals","shoessneakers":"Shoes sneakers","shortsboard":"Shorts board","shortsswim":"Shorts swim","skirttube":"Skirt tube","sockssports":"Socks sports","specsrectangle":"Specs rectangle","sweatshirtcrewneck":"Sweatshirt crew neck","swimsuitsport":"Swimsuit sport","tanktopsports":"Tank top sports","tshirtcrewneck":"T-shirt crew neck","undiesswimming":"Undies swimming","watchcrowex":"Watch Crowex"};
// Five real garment families a character, all their colours (engine garmentfamilies.py, 1.56.0), for the swatch tiles
const DEMO_FAMILY_GARMENTS = {"jason":[["35d3d400","hats","",""],["2166ab26","hats","",""],["13800f59","hats","",""],["7d38e2cd","hats","",""],["753d0b38","shoes","","garment_s01_bootslogger_mr1_000_009"],["1875cdfb","shoes","","garment_s01_bootslogger_mr1_000_010"],["494fafae","shoes","","garment_s01_bootslogger_mr1_000_011"],["33e084d0","shoes","","garment_s01_bootslogger_mr1_000_012"],["68012ed4","tops","",""],["b467f345","tops","","garment_s01_hoodiepullover_mr1_003_016"],["86881786","tops","","garment_s01_hoodiepullover_mr1_003_017"],["38c17bf2","tops","","garment_s01_hoodiepullover_mr1_003_018"],["0a829f75","tops","","garment_s01_hoodiepullover_mr1_003_019"],["81f18ced","tops","","garment_s01_hoodiepullover_mr1_003_020"],["67d9cb18","bottoms","","garment_s01_pantscargo_mr1_002_001"],["0dc216ea","bottoms","","garment_s01_pantscargo_mr1_002_002"],["48508c06","bottoms","","garment_s01_pantscargo_mr1_002_003"],["7a3f6fe3","bottoms","","garment_s01_pantscargo_mr1_002_004"],["e74cc9dc","bottoms","","garment_s01_pantscargo_mr1_002_005"],["30860462","glasses","","garment_s01_shadesaviators_mr1_001_001"],["e6f27fc5","glasses","",""],["0dbc2704","glasses","",""],["f9f575bd","glasses","",""],["77a11297","glasses","","garment_s01_shadesaviators_mr1_001_006"],["106c6539","glasses","",""],["c4e3a6c8","glasses","",""]],"lucia":[["5f5ca9d3","hats","",""],["3aea60f3","hats","",""],["2c8cc438","hats","",""],["2837bb8e","hats","",""],["64943848","bottoms","",""],["733d559a","bottoms","",""],["38f46105","bottoms","",""],["57b09e81","bottoms","",""],["2c1bc754","bottoms","","garment_s01_basebottomssports_fr1_005_006"],["0fc8e536","tops","",""],["32682a74","tops","",""],["821f49e1","tops","",""],["93dded5e","tops","",""],["5eeff974","shoes","",""],["161fe7d1","shoes","",""],["dbb8f304","shoes","",""],["b20e9fb0","shoes","",""],["1de6a322","glasses","","garment_s01_shadesaviators_fr1_002_002"],["13a38e9c","glasses","","garment_s01_shadesaviators_fr1_002_003"],["49737a3b","glasses","","garment_s01_shadesaviators_fr1_002_004"],["e4ff3154","glasses","","garment_s01_shadesaviators_fr1_002_006"],["daaa1caa","glasses","","garment_s01_shadesaviators_fr1_002_007"]]};
const DEMO_FAMILIES = {"keys":["J:bandanaheadband_mr1_000:8bf8893c","J:bootslogger_mr1_000:4731c802","J:hoodiepullover_mr1_003:db8ad80b","J:pantscargo_mr1_002:b99b2fb2","J:shadesaviators_mr1_001:3035c2fb","L:bandanapirate_fr1_003:a456b9f4","L:basebottomssports_fr1_005:532c3c91","L:basetopssports_fr1_009:74c5a561","L:bootsankle_fr1_000:7698a82f","L:shadesaviators_fr1_002:b28a8ff3"],"fams":[["jason","Adorn Tied Bandana",[]],["jason","Hinterland Logger Boots",[]],["jason","Key Lento Sunset Hoodie",["long sleeves"]],["jason","Slim Second-Hand Cargos",[]],["jason","Double Bar Aviators",[]],["lucia","Adorn Tied Headscarf",[]],["lucia","Eris Basics Shorts",[]],["lucia","Mesh Long Sleeve Top",["long sleeves"]],["lucia","Side Zip Ankle Boots",[]],["lucia","Flat Top Aviators",[]]],"vars":{"35d3d400":[0,"Black Paisley","g","#212121","swatch","black"],"2166ab26":[0,"Navy Paisley","g","#15253e","swatch","navy"],"13800f59":[0,"Scarlet Paisley","g","#76262a","swatch","brown"],"7d38e2cd":[0,"Forest Green Paisley","g","#1f281d","swatch","black"],"753d0b38":[1,"Pre-Faded Brown Leather","g","#625858","swatch","grey"],"1875cdfb":[1,"Black Suede","g","#111111","swatch","black"],"494fafae":[1,"Stone Suede & Green Fade","g","#b6a685","swatch","khaki"],"33e084d0":[1,"Cedar Patent Leather","g","#474334","swatch","black"],"68012ed4":[2,"Midnight Blue","g","#15253e","swatch","navy"],"b467f345":[2,"Light Gray Heather Melange","g","#6d6d6d","swatch","grey"],"86881786":[2,"White Heather Melange","g","#d8d8d8","swatch","white"],"38c17bf2":[2,"Pale Blue","g","#c9e6e4","swatch","white"],"0a829f75":[2,"Burgundy","g","#532e37","swatch","black"],"81f18ced":[2,"Cream","g","#f0e5d3","swatch","cream"],"67d9cb18":[3,"Distressed Olive","g","#616457","swatch","grey"],"0dc216ea":[3,"Salamander Camo","g","#494b3e","swatch","black"],"48508c06":[3,"Earthy Digital Camo","g","#293725","swatch","black"],"7a3f6fe3":[3,"Drab Camo","g","#9a9a80","swatch","khaki"],"e74cc9dc":[3,"Forest Camo","g","#464138","swatch","black"],"30860462":[4,"Gold & Gray","g","#716244","swatch","brown"],"e6f27fc5":[4,"Gold & Brown","g","#72654f","swatch","grey"],"0dbc2704":[4,"Gold & Burgundy","g","#72654f","swatch","grey"],"f9f575bd":[4,"Silver & Mirrored","g","#868686","swatch","grey"],"77a11297":[4,"Silver & Brown","g","#919090","swatch","grey"],"106c6539":[4,"Gold & Yellow","g","#856e46","swatch","olive"],"c4e3a6c8":[4,"Gold & Black","g","#856e46","swatch","olive"],"5f5ca9d3":[5,"Black Paisley","g","#212121","swatch","black"],"3aea60f3":[5,"Navy Paisley","g","#15253e","swatch","navy"],"2c8cc438":[5,"Pastel Pink Paisley","g","#d8a1bd","swatch","pink"],"2837bb8e":[5,"Forest Green Paisley","g","#1f281d","swatch","black"],"64943848":[6,"Black & Aquamarine","g","#1b1b1b","swatch","black"],"733d559a":[6,"Fuchsia & Aquamarine","g","#bb1c5c","swatch","red"],"38f46105":[6,"Aquamarine & Fuchsia","g","#2cb0d1","swatch","silver"],"57b09e81":[6,"Black & White","g","#1b1b1b","swatch","black"],"2c1bc754":[6,"White & Black","g","#e1e1e1","swatch","white"],"0fc8e536":[7,"Black","g","#1b1b1b","swatch","black"],"32682a74":[7,"Pastel Pink","g","#534355","swatch","navy"],"821f49e1":[7,"Bright Teal","g","#10554d","swatch","black"],"93dded5e":[7,"Sandstone","g","#b4b1b0","swatch","silver"],"5eeff974":[8,"Taupe Suede","g","#746860","swatch","grey"],"161fe7d1":[8,"Black Suede","g","#1e1e1e","swatch","black"],"dbb8f304":[8,"Cheetah Print","g","#b7875d","swatch","khaki"],"b20e9fb0":[8,"Brown Suede","g","#473226","swatch","black"],"1de6a322":[9,"Magenta","g","#ad0045","swatch","red"],"13a38e9c":[9,"White, Pink & Teal Retro","g","#c1c1c1","swatch","silver"],"49737a3b":[9,"White & Orange","g","#989898","swatch","grey"],"e4ff3154":[9,"Black & Purple","g","#282828","swatch","black"],"daaa1caa":[9,"Tortoiseshell & Brown","g","#aa9e77","swatch","khaki"]}};
const DEMO_TAGS = (i: number) => (i % 9 === 4 ? ['edited'] : i % 11 === 7 ? ['game', 'edition'] : ['game']);
const FAKE_CATALOG = {
  tags: { game: 'seen in a game-written save', edited: 'only seen in edited saves', edition: 'edition or bonus item', story: 'story item' },
  types: DEMO_TYPES,
  items: [
    // gear for the demo's owned guns (5ea6e528 is Lucia's first gun, 5ea6e529 Jason's)
    { id: 'b0000001', k: 'attachment', l: 1, c: 'LJ', s: 'x', cat: 'gear', tg: ['game'], n: 'weaponmod_pistol_heavy_supp_01', g: ['5ea6e528', '5ea6e529'] },
    { id: 'b0000002', k: 'attachment', l: 1, c: 'LJ', s: 'x', cat: 'gear', tg: ['game'], n: 'weaponmod_pistol_heavy_mag_ext_01', t: 'Extended Clip', g: ['5ea6e528'] },
    { id: 'b0000003', k: 'attachment', l: 1, c: 'LJ', s: 'x', cat: 'gear', tg: ['edited'], n: 'weaponmod_pistol_heavy_sight_dot_02', g: ['5ea6e528'] },
    { id: 'b0000004', k: 'camo', l: 1, c: 'LJ', s: 'x', cat: 'gear', tg: ['game'], t: 'Leonida Tiger', g: ['5ea6e528', '5ea6e529'] },
    { id: 'b0000005', k: 'weapon_kit', l: 1, c: 'LJ', s: 'x', cat: 'gear', tg: ['edited', 'edition'], n: 'weaponkit_pistol_heavy_shop_featured_01', t: 'Gold Leaf Edition', g: ['5ea6e528'] },
    { id: 'b0000006', k: 'finish', l: 1, c: 'LJ', s: 'x', cat: 'gear', tg: ['game'], t: 'Brushed Steel', g: ['5ea6e529'] },
    ...(['lucia', 'jason'] as const).flatMap((who) =>
      DEMO_GARMENTS[who].map(([id, cat, t, n], i) => ({ id, k: 'clothing', l: 4, c: who === 'lucia' ? 'L' : 'J', s: cat, cat, tg: DEMO_TAGS(i), n, ...(t ? { t } : {}) })),
    ),
    ...(['lucia', 'jason'] as const).flatMap((who) =>
      DEMO_FAMILY_GARMENTS[who].map(([id, cat, t, n]) => ({ id, k: 'clothing', l: 4, c: who === 'lucia' ? 'L' : 'J', s: cat, cat, tg: ['game'], n, ...(t ? { t } : {}) })),
    ),
    ...[['clothing', 'tops'], ['clothing', 'hats'], ['makeup', 'cosmetics'], ['nail_polish', 'cosmetics'], ['tattoo', 'tattoos'], ['piercing', 'piercings']].map(([k, cat], i) => ({
      id: (0xc3a10000 + i * 7919).toString(16), k, l: 1, c: 'LJ', s: 'x', cat, tg: ['game'],
    })),
    { id: 'd4000001', k: 'phone_ringtone', l: 1, c: 'LJ', s: 'x', cat: 'phone', tg: ['game'], n: 'phone_mod_ringtone_03' },
    { id: 'd4000002', k: 'phone_case', l: 1, c: 'LJ', s: 'x', cat: 'phone', tg: ['game'], n: 'phone_mod_case_f_default' },
  ],
  families: DEMO_FAMILIES,
  guns: {},
  itemLimit: 4095,
  itemMax: 4422,
};
// Saved outfits as engine 1.56.0 reads them from the repo's story-complete preset (outfits.read): every ready-made
// outfit and the first 20 story looks a character, made by scratch tooling from GET /api/items.
function fakeItems() {
  const ch = (key: 'lucia' | 'jason', name: string) => ({
    key, name, problem: null, items: 247, have: [DEMO_GARMENTS[key][0][0], DEMO_FAMILY_GARMENTS[key][1][0]],
    guns: key === 'lucia'
      ? { '5ea6e528': { base: true, kitInUse: true, kits: [], parts: ['b0000002'] } }
      : { '5ea6e529': { base: true, kitInUse: true, kits: [], parts: [] } },
  });
  return {
    characters: [ch('lucia', 'Lucia'), ch('jason', 'Jason')],
    outfits: FAKE_OUTFITS,
    // Lucia's barber/salon is stuck in the demo (extra shop cosmetics); Jason's is clean.
    removable: {
      lucia: { items: ['c3a10002', 'c3a10003', 'c3a1c7d1', 'c3a1e6c0'], count: 4, byKind: { hair: 2, makeup: 1, tattoo: 1 }, unlisted: 1 },
      jason: { items: [], count: 0, byKind: {}, unlisted: 0 },
    },
    errors: {},
    variantStates: { count: 2, owned: 18, unlisted: 0, problem: null },
  };
}

const FAKE_WORLD = {
  // the engine's teleport read of the story-complete preset (teleport.py: where it loads in, the named spots)
  teleport: FAKE_TELEPORT,
  clock: { hour: 14, minute: 20 },
  health: 180,
  healthMax: 250,
  armour: 40,
  armourMax: 150,
  levels: { max: null, problem: null, characters: [
    { key: 'lucia', name: 'Lucia', levels: { muscle: { value: 1, stat: 1, max: 4 }, cardio: { value: 2, stat: 2, max: 3 }, focus: { value: 0, stat: 0, max: 3 } } },
    { key: 'jason', name: 'Jason', levels: { muscle: { value: 2, stat: 2, max: 4 }, cardio: { value: 0, stat: 0, max: 3 }, focus: { value: 1, stat: 1, max: 3 } } },
  ] },
  growth: { max: 100, problem: null, characters: ['lucia', 'jason'].map((key) => ({ key, name: key === 'lucia' ? 'Lucia' : 'Jason', capacities: {
    healthmax: { value: 62, label: 'Health', max: 100, consistent: true },
    staminamax: { value: 48, label: 'Stamina', max: 100, consistent: true },
    meleestaminamax: { value: 35, label: 'Melee stamina', max: 100, consistent: true },
    specialabilitymax: { value: 50, label: 'Focus', max: 100, consistent: true },
  } })) },
  player: { skillMin: 1, skillMax: 99, profileMin: -100, profileMax: 0.25, profileNewGame: -25, relationshipForceLevel: 4, relationship: { value: 52, lowerCap: 20, cap: 69, level: 2, locked: false, disabled: false, problem: null }, characters: ['lucia', 'jason'].map((key) => ({ key, name: key === 'lucia' ? 'Lucia' : 'Jason', meter: 40, skills: [12, 30, 8, 22, 5, 40, 18, 9], profile: -25, attributesProblem: null, vest: key === 'lucia' ? { state: 'can_add', armour: 0, max: 150, owned: true, canWear: true, canRemove: true, removeProblem: null } : { state: 'worn', armour: 150, max: 150, owned: true, canWear: false, canRemove: true, removeProblem: null } })) },
  fog: { regions: { named: 20, cells: 310 }, mapTotal: 889, missing: 559, problem: null },
  errors: {},
};

const FAKE_COMPLETION = {
  // missed events and story fixes as the engine reads the story-complete preset, heist prep as it reads story-halfway (1.56.0)
  ...{"missedEvents":{"events":[{"key":"collab1010","name":"1010 x Grotti Collab","kind":"post","state":"missed","present":true,"alreadyOn":false,"canReoffer":true,"status":"tested"},{"key":"noPawsClause","name":"No Paws Clause","kind":"encounter","state":"open","present":null,"alreadyOn":false,"canReoffer":false,"status":"experimental"},{"key":"badDriver","name":"Bad Driver!","kind":"task","state":"done","present":null,"alreadyOn":null,"canReoffer":false,"status":null}],"default":"read","problem":null},"storyFixes":{"fixes":[{"key":"raulCall","name":"Raul won’t call Lucia (Chapter 4)","state":"done","canFix":false,"status":"reported","photoShoot":true}],"problem":null},"heistPrep":{"heists":[{"key":"bank","name":"The Cartel Heist (bank)","state":"active","steps":[{"key":"plan1","n":1,"required":true,"done":true,"unlock":"7835c38e"},{"key":"towers","n":2,"required":true,"done":false,"count":0,"of":3},{"key":"plan3","n":3,"required":false,"done":false,"unlock":"82a7d7b1"},{"key":"plan4","n":4,"required":false,"done":false,"unlock":"f452267f"}],"finaleReady":false},{"key":"airport","name":"The airport heist","state":"not_started","steps":[{"key":"plan1","n":1,"required":true,"done":false,"unlock":"6fcbf3cf"},{"key":"plan2","n":2,"required":true,"done":false,"unlock":"5aeb2b8c"},{"key":"plan3","n":3,"required":true,"done":false,"unlock":"fea3d954"},{"key":"plan4","n":4,"required":false,"done":false,"unlock":"38892a36"}],"finaleReady":false}],"towers":{"count":0,"of":3,"ids":[],"canRaise":false,"why":"no_towers"},"intel":{"have":false,"canAdd":false,"why":"no_missing_link"},"problem":null}},
  checklist: {
    overall: { percent: 89.1 },
    lines: [
      ['story', 'STORY COMPLETION', 100, 100], ['optionaltasks', 'OPTIONAL TASKS COMPLETED', 74, 100], ['gangs', 'GANG OPERATIONS CLEARED', 25, 39],
      ['bankjobs', 'BANK JOBS FULLY COMPLETED', 22, 22], ['stickups', 'STICK UPS FULLY COMPLETED', 50, 50], ['vaults', 'VAULTS HIT', 8, 8],
      ['kenton', 'KENTON SETS COMPLETED', 2, 5], ['cardsets', 'COLLECTIBLE CARD SETS FOUND', 9, 15], ['waink', 'WAINK LOCATIONS SCANNED', 41, 100],
      ['underwater', 'UNDERWATER DISCOVERIES FOUND', 12, 33], ['magazines', 'MAGAZINES, BOOKS & COMICS FOUND', 30, 30],
      ['flamingos_or_playlists_1', 'COCAINE FLAMINGOS DESTROYED', 38, 100], ['shootingranges', 'SHOOTING RANGE GOLD MEDALS', 42, 42],
      ['races', 'UNIQUE RACES WON', 30, 30], ['stunts', 'STUNTS COMPLETED', 212, 300], ['hoops', 'BASKETBALL HOOPS', 90, 90],
      ['vehicles', 'BASE MODEL VEHICLES', 200, 200], ['weapons', 'STANDARD ISSUE WEAPONS', 50, 50], ['animals', 'ANIMALS', 61, 100],
    ].map(([key, label, value, of]) => ({ key, label, section: 'Main', value, of, percent: Math.round(((value as number) / (of as number)) * 100), done: value === of })),
  },
  robberies: { lines: [] },
  activities2: { lines: [{ key: 'shootingranges', confidence: 'verified' }, { key: 'races', confidence: 'inferred' }, { key: 'bret', confidence: 'inferred' }] },
  // the repairs as the engine reads them on the story-complete preset, a bulk-edited save (collectibles2 REPAIRS, 1.56.0)
  collectibles: { categories: [FAKE_REPAIRS.cards, { key: 'magazines' }], repairs: FAKE_REPAIRS.repairs },
  // two stuck hideouts in hideoutwatches.py read()'s shape: one whose watch is known, one that lists the bulk-added watches
  hideoutWatches: {
    feature: 'hideoutWatches',
    risk: 'experimental',
    offered: true,
    locations: [
      { owner: 'compoundguardiabrothersdistrib', label: 'Casa Guardia', item: 'Crowex Watch', brand: 'crowex', basis: 'known', canRepair: true, why: null, garments: [{ who: 'lucia', name: 'garment_s01_watchcrowex_fr1_000_001', id: 'd3e0a001', label: 'Crowex Oyster, gold' }] },
      {
        owner: 'compoundwatsonbaysafehouse', label: 'Watson Bay Safehouse', item: 'Blanc & Giroux Watch', brand: 'blancgiroux', basis: 'bulk', canRepair: true, why: null,
        garments: [
          { who: 'lucia', name: 'garment_s01_watchblancgiroux_fr1_001_001', id: 'd3e0a002', label: 'Blanc & Giroux Classique, steel' },
          { who: 'lucia', name: 'garment_s01_watchblancgiroux_fr1_001_002', id: 'd3e0a003', label: 'Blanc & Giroux Classique, rose gold' },
        ],
      },
    ],
  },
  compendium: { counters: {} },
  gangs: { allGangs: {} },
  tasks: { counter: 74 },
  stunts: { groups: [{ id: 'jumps', done: 40, count: 50 }, { id: 'bridges', done: 3, count: 10 }] },
  cheats: { cheats: Array.from({ length: 62 }, (_, i) => ({ id: i.toString(16).padStart(8, '0'), name: `Cheat ${i + 1}`, unlocked: i < 4 })), unlocked: 4, storyFlag: { set: false } },
  errors: {},
};

const FAKE_TROPHIES = {
  summary: { total: 8, settable: 4, settableDone: 1 },
  awards: { done: 2, of: 54, problem: null },
  trophies: [
    { id: 'stunts', name: 'Airborne', grade: 'silver', hidden: false, req: 'Complete every stunt jump.', settable: true, plan: { lines: [], stunts: true, fog: false, levels: null }, reason: null, state: 'partial', detail: { value: 20, of: 50, unit: 'count' }, tested: true },
    { id: 'map', name: 'Leonida Explorer', grade: 'bronze', hidden: false, req: 'Uncover the whole map.', settable: true, plan: { lines: [], stunts: false, fog: true, levels: null }, reason: null, state: 'partial', detail: { value: 330, of: 889, unit: 'count' }, tested: true },
    { id: 'strong', name: 'Built Different', grade: 'bronze', hidden: false, req: 'Max out strength for both characters.', settable: true, plan: { lines: [], stunts: false, fog: false, levels: { lucia: { muscle: 4 }, jason: { muscle: 4 } } }, reason: null, state: 'none', detail: { value: 3, of: 8, unit: 'count' }, tested: false },
    { id: 'heists', name: 'Big Score', grade: 'gold', hidden: false, req: 'Rob every bank vault.', settable: true, plan: { lines: ['vaults'], stunts: false, fog: false, levels: null }, reason: null, state: 'done', detail: { value: 13, of: 13, unit: 'count' }, tested: true },
    { id: 'story1', name: 'Ride or Die', grade: 'gold', hidden: true, req: 'Complete the story.', settable: false, plan: null, reason: 'story', state: null, detail: null, tested: false },
    { id: 'spend', name: 'Big Spender', grade: 'bronze', hidden: false, req: 'Spend $1,000,000 in shops.', settable: false, plan: null, reason: 'money', state: null, detail: null, tested: false },
    { id: 'hundred', name: 'A Long Road', grade: 'gold', hidden: false, req: 'Reach 100% completion.', settable: false, plan: null, reason: 'hundred', state: 'partial', detail: { value: 38.4, of: 100, unit: 'percent' }, tested: false },
    { id: 'plat', name: 'Leonida Legend', grade: 'platinum', hidden: false, req: 'Unlock every other trophy.', settable: false, plan: null, reason: 'platinum', state: null, detail: null, tested: false },
  ],
};

