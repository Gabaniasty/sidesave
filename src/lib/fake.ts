/**
 * Demo mode: answers the engine's API from made-up data, so the app can be tried and
 * filmed without a PS5. Nothing here talks to a console or to GarlicSaves.
 */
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
    case '/api/upload':
      cryptoFile = S.slots.find((s) => s.modified)?.file ?? '';
      runJob('upload', [['encrypting', 6000], ['importing', 600], ['preparing', 900], ['waiting_console', 3500], ['console_connected', 800], ['transferring', 2000, true], ['uploaded', 200]], () => (S.readyToUpload = false));
      return clone(S);
    case '/api/restore':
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
    guns: { characters: [ch('lucia', 'Lucia', 5), ch('jason', 'Jason', 3)], itemMax: 4422 },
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
  return {
    vehicles: owned.map((c, i) => ({ model: c.model, label: c.label, where: 'garage', property: 'g1', spot: i, spotId: `g1:${i}`, record: 'game', key: `k${i}`, plate: i === 0 ? 'EN4  76T' : null, plateEdit: i === 0, plateWhy: i === 0 ? null : 'not_parked', guid: (0x1000 + i).toString(16).padStart(16, '0'), tagged: i === 1, untagEdit: i === 1, upgradeEdit: i === 0, upgrades: i === 0 ? { installed: [], canAdd: ['turbo', 'transmission', 'nitrous'], blocked: [] } : null })),
    untag: { count: 1, experimental: true, tested: false },
    spots: Array.from({ length: 10 }, (_, i) => ({ id: `g1:${i}`, property: 'g1', label: 'Little Havana garage', garage: 'garage_10', ambient: false, index: i, free: i >= 3, experimental: false })),
    freeSpots: 7,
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
const DEMO_OUTFITS = {"jason":[["Dirt Bike","563e915a",["62c270c5","9845448e","8c81e84d","7a223a03","ec51037d","53a416ea","49cb59be","870b4320"]],["Football","6d89bedc",["c392add1","844e9513","8b7b1911","37936b80","0308edf7","b5ab595b"]],["Jumpsuit","880274e1",["fe635241","1ad5fdea","44dec54b","f9ea65e1"]],["Officer XXX","9c0b9d3b",["7714ce5e","e49462f2","c8d69f59","d2933533"]],["Mascot","9dc7a0b3",["b6f2da7a","ecd49679","6df7e091","37d14207","918a3c27"]],["Soldier","a1205245",["6b6e1203","404d9e19","89174c8c","82c4094b","975df912","54c397b0","a66d06e4","960ac1f8"]],["SWAT","b8a05664",["5599fb5b","f6343f87","7824ca27","4efa7dce","fffc9516","c3cfb786"]],["Diver","ca6379ea",["d28a15ab","8459f6c8","ad72fb7e","04fe4273","f8b8a182","3ca5f7b6","0211d64c"]],["Nudist","e251a9c6",["5de8bb60"]],["Police","fd375f91",["c8d69f59","03b49e0f","cf058940","e928138c","24323a74","7714ce5e"]],["Costume Party","fefd631d",["72909e34","fc317d49","bdfb6b05","b01fda7c","bb95c020","8175868d","e8b80b13"]]],"lucia":[["Dirt Bike","563e915a",["dbde4a3f","83cab552","1b3f8f56","57083a58","18b2f3a2","d047460f","7e7b7381","ea8316ae"]],["Lingerie","6d89bedc",["3efa68a5","270b4a67"]],["Stripper","880274e1",["5fbc5b9f","f00d49e6","5981b546","fe941ccf","11a1bdcf","8f0f8625"]],["Diver","9c0b9d3b",["74c5e395","115b0a2f","1f0413a1","f7016e22","6a1347bd","f6d46238"]],["Jumpsuit","9dc7a0b3",["4f4a1246","245e8b26","06acd848","f402de5f","db6ffe03"]],["Coming Home","a1205245",["f0ded209","e99aead9","024729fc","e6c064f9","def65190"]],["Colossus","b8a05664",["8175868d","bdfb6b05","bb95c020","b01fda7c","72909e34","5fbc5b9f","e91b96f1"]],["Operation Savage Glory","ca6379ea",["ee156d7e","07bac6e5","aa9decef","bad36614","b9691420","86094201","572496a3","46c38801"]],["Nudist","e251a9c6",["c0c41438","cea5ad51"]],["Nudist","fd375f91",["c0c41438","de83cfed"]],["Police","fefd631d",["72e81543","a1f3e038","24fa27f3","bc6fec64","013863ac","bc3515b9","ccffceef"]]]};
const DEMO_GARMENTS = {"jason":[["0100faef","bottoms","","garment_s01_pantstrack_mr1_005_006"],["01b8f8cf","bottoms","","garment_s01_pantstrack_mr1_014_003"],["0211d64c","bottoms","","garment_s01_shortsboard_mr1_003_002"],["02202800","bottoms","","garment_s01_shortsswim_mr1_010_007"],["020ebcbf","glasses","","garment_s01_shadessquare_mr1_004_042"],["0225c215","glasses","","garment_s01_shadeswrap_mr1_000_009"],["054d9666","glasses","","garment_s01_shadesaviators_mr1_002_002"],["063f058e","glasses","","garment_s01_shadesaviators_mr1_006_002"],["02b7f402","hats","","garment_s01_hatbucket_mr1_005_008"],["03800c02","hats","","garment_s01_hatcapcasual_mr1_001_037"],["06df1abc","hats","","garment_s01_hatcapcasual_mr1_001_047"],["0ca46b36","hats","","garment_s01_hatcapcasual_mr1_009_010"],["1f1e3ca3","jewellery","","garment_s01_necklacechain_mr1_008_003"],["24b8a213","jewellery","","garment_s01_braceletbangle_mr1_002_003"],["36f94694","jewellery","","garment_s01_braceletbangle_mr1_002_004"],["3ca00518","jewellery","","garment_s01_watchcrowex_mr1_002_001"],["00663c84","shoes","","garment_s01_sockssports_mr1_000_003"],["00a7773d","shoes","","garment_s01_shoessneakers_mr1_050_006"],["0119a2f3","shoes","","garment_s01_bootslogger_mr1_000_007"],["0284d4c7","shoes","","garment_s01_bootstactical_mr1_000_002"],["00233eb5","tops","","garment_s01_tshirtcrewneck_mr1_012_099"],["00cf3d69","tops","","garment_s01_sweatshirtcrewneck_mr1_004_033"],["01054c8c","tops","","garment_s01_shirtcasual_mr1_017_016"],["01400238","tops","","garment_s01_sweatshirtcrewneck_mr1_003_017"],["64d617b9","underwear","","garment_s01_undiesswimming_mr1_000_003"],["71a6b15a","underwear","","garment_s01_undiesswimming_mr1_000_002"],["8211522f","underwear","","garment_s01_undiesswimming_mr1_000_001"]],"lucia":[["00897030","bottoms","","garment_s01_basebottomssports_fr1_005_008"],["00aa9854","bottoms","","garment_s01_skirttube_fr1_000_001"],["0161ca1e","bottoms","","garment_s01_pantsjeans_fr1_047_003"],["01c54f24","bottoms","","garment_s01_pantstrack_fr1_005_008"],["01392584","glasses","","garment_s01_shadessquare_fr1_007_001"],["06b222e8","glasses","","garment_s01_shadeswrap_fr1_000_011"],["09917ffc","glasses","","garment_s01_shadesrectangle_fr1_000_004"],["0ba6b013","glasses","","garment_s01_specsrectangle_fr1_006_002"],["00da247c","hats","","garment_s01_hatbucket_fr1_005_009"],["01e19206","hats","","garment_s01_hatcapcasual_fr1_001_050"],["02329f04","hats","","garment_s01_hatcapcasual_fr1_001_044"],["06ce9b27","hats","","garment_s01_hatbucket_fr1_007_003"],["02693b83","jewellery","","garment_s01_braceletbangle_fr1_009_002"],["058d22f6","jewellery","","garment_s01_necklacechain_fr1_015_002"],["0767b679","jewellery","","garment_s01_necklacechain_fr1_012_001"],["0f864f0d","jewellery","","garment_s01_watchcrowex_fr1_000_003"],["0099f1ef","shoes","","garment_s01_shoessneakers_fr1_057_020"],["00a7efcf","shoes","","garment_s01_shoessneakers_fr1_057_008"],["01627bee","shoes","","garment_s01_shoessandals_fr1_012_005"],["01732501","shoes","","garment_s01_shoesflipflops_fr1_002_003"],["004a0f51","tops","","garment_s01_tanktopsports_fr1_001_011"],["006fcbca","tops","","garment_s01_jacketbomber_fr1_003_009"],["00eb36e5","tops","","garment_s01_hoodiepullover_fr1_011_010"],["011ebbef","tops","","garment_s01_hoodiezip_fr1_004_008"],["008ef27d","underwear","","garment_s01_brasports_fr1_006_007"],["01338471","underwear","","garment_s01_brabikini_fr1_016_001"],["018d43c4","underwear","","garment_s01_swimsuitsport_fr1_004_002"],["01e2019e","underwear","","garment_s01_brasports_fr1_000_003"]]};
const DEMO_TYPES = {"basebottomssports":"Base bottoms sports","bootslogger":"Boots logger","bootstactical":"Boots tactical","brabikini":"Bra bikini","braceletbangle":"Bracelet bangle","brasports":"Bra sports","hatbucket":"Hat bucket","hatcapcasual":"Hat cap casual","hoodiepullover":"Hoodie pullover","hoodiezip":"Hoodie zip","jacketbomber":"Jacket bomber","necklacechain":"Necklace chain","pantsjeans":"Pants jeans","pantstrack":"Pants track","shadesaviators":"Shades aviators","shadesrectangle":"Shades rectangle","shadessquare":"Shades square","shadeswrap":"Shades wrap","shirtcasual":"Shirt casual","shoesflipflops":"Shoes flip-flops","shoessandals":"Shoes sandals","shoessneakers":"Shoes sneakers","shortsboard":"Shorts board","shortsswim":"Shorts swim","skirttube":"Skirt tube","sockssports":"Socks sports","specsrectangle":"Specs rectangle","sweatshirtcrewneck":"Sweatshirt crew neck","swimsuitsport":"Swimsuit sport","tanktopsports":"Tank top sports","tshirtcrewneck":"T-shirt crew neck","undiesswimming":"Undies swimming","watchcrowex":"Watch Crowex"};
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
      DEMO_GARMENTS[who].map(([id, cat, t, n], i) => ({ id, k: 'clothing', l: 4, c: who === 'lucia' ? 'L' : 'J', s: 'x', cat, tg: DEMO_TAGS(i), n, ...(t ? { t } : {}) })),
    ),
    ...[['clothing', 'tops'], ['clothing', 'hats'], ['makeup', 'cosmetics'], ['nail_polish', 'cosmetics'], ['tattoo', 'tattoos'], ['piercing', 'piercings']].map(([k, cat], i) => ({
      id: (0xc3a10000 + i * 7919).toString(16), k, l: 1, c: 'LJ', s: 'x', cat, tg: ['game'],
    })),
    { id: 'd4000001', k: 'phone_ringtone', l: 1, c: 'LJ', s: 'x', cat: 'phone', tg: ['game'], n: 'phone_mod_ringtone_03' },
    { id: 'd4000002', k: 'phone_case', l: 1, c: 'LJ', s: 'x', cat: 'phone', tg: ['game'], n: 'phone_mod_case_f_default' },
  ],
  guns: {},
  itemLimit: 4095,
  itemMax: 4422,
};
// The engine's 11 outfit slots and each character's offered outfits in them (engine/outfitdata.py, real garments).
const OUTFIT_SLOTS = ['563e915a', '6d89bedc', '880274e1', '9c0b9d3b', '9dc7a0b3', 'a1205245', 'b8a05664', 'ca6379ea', 'e251a9c6', 'fd375f91', 'fefd631d'];
const OUTFITS = {
  lucia: OUTFIT_SLOTS.map((s) => DEMO_OUTFITS.lucia.find((o) => o[1] === s)),
  jason: OUTFIT_SLOTS.map((s) => DEMO_OUTFITS.jason.find((o) => o[1] === s)),
};
// Lucia: 5 slots in use (Dirt Bike copied in before, and 4 of her own, one in Nudist's slot); Jason: only Dirt Bike.
const USED: Record<'lucia' | 'jason', number[]> = { lucia: [0, 1, 4, 5, 8], jason: [0] };
function fakeItems() {
  const ch = (key: 'lucia' | 'jason', name: string) => ({
    key, name, problem: null, items: 247, have: [DEMO_GARMENTS[key][0][0]],
    guns: key === 'lucia'
      ? { '5ea6e528': { base: true, kitInUse: true, kits: [], parts: ['b0000002'] } }
      : { '5ea6e529': { base: true, kitInUse: true, kits: [], parts: [] } },
  });
  const oc = (key: 'lucia' | 'jason', name: string) => ({
    key, name, problem: null, itemsProblem: null, free: 11 - USED[key].length, inUse: USED[key].length,
    outfits: OUTFITS[key].map((o, i) => ({
      id: `${key[0]}-${OUTFIT_SLOTS[i]}`, name: (o?.[0] as string) ?? null, number: i + 1, slot: OUTFIT_SLOTS[i], src: 'both',
      state: i === 0 ? 'has' : USED[key].includes(i) ? 'slot_in_use' : 'add',
      garments: ((o?.[2] ?? []) as string[]).map((id) => ({ id, state: '44e21c90', catalog: false, owned: false, n: null })),
    })),
    outfitSlots: OUTFIT_SLOTS.map((slot, i) => ({ slot, empty: !USED[key].includes(i), has: i === 0 ? `${key[0]}-${slot}` : null })),
  });
  return {
    characters: [ch('lucia', 'Lucia'), ch('jason', 'Jason')],
    outfits: { characters: [oc('lucia', 'Lucia'), oc('jason', 'Jason')] },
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
  collectibles: { categories: [{ key: 'cards' }, { key: 'magazines' }] },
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

