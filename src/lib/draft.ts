/**
 * The changes a player has picked for one save, kept on this side until they press
 * Save. toPatch() turns them into the body of the engine's POST /api/patch.
 */
import { isAutosave, type Slot } from './sg';

export type Who = 'lucia' | 'jason';
export const WHO: Who[] = ['lucia', 'jason'];
export const whoName = (w: Who) => (w === 'lucia' ? 'Lucia' : 'Jason');
export const invOf = (w: Who) => (w === 'lucia' ? 0 : 1);

export type ValueEdit = { inv: number; idx: number; value: number; newValue: number; label: string; stacks?: boolean };

export type LevelKey = 'muscle' | 'cardio' | 'focus';
export type GrowthKey = 'healthmax' | 'staminamax' | 'meleestaminamax' | 'specialabilitymax';

/** One character's World edits. vest: give an owned vest its armour; wearVest: put it on; removeVest: take every vest and
 *  its armour away, so a new one can be bought and its colour picked (can't go with the other two). */
export type CharEdit = { skills?: number; meter?: 'full'; profile?: number; vest?: true; wearVest?: true; removeVest?: true };

export type WorldEdit = {
  time?: { hour: number; minute: number };
  health?: number;
  armour?: 'full';
  fog?: 'known';
  /** Jason and Lucia's relationship score, within the story's caps; or relationshipForce, which unlocks it and maxes it out. */
  relationship?: number;
  relationshipForce?: true;
  levels?: Partial<Record<Who, Partial<Record<LevelKey, number>>>>;
  growth?: Partial<Record<Who, Partial<Record<GrowthKey, number>>>>;
  lucia?: CharEdit;
  jason?: CharEdit;
  /** Where the save loads the player in (engine teleport.py, experimental): a marker on the map, or a named spot. */
  teleport?: { marker: { x: number; y: number; level: 'street' | 'lowest' | 'upper' } } | { spot: string };
};

export type Draft = {
  money: Record<string, ValueEdit>;
  ammo: Record<string, ValueEdit>;
  /** Guns to add. ids are all picks; exp marks the experimental recipes among them and copy the guns copied from the other character. */
  guns: Partial<Record<Who, { ids: string[]; labels: string[]; exp?: string[]; copy?: string[] }>>;
  /** Standout weapons (engine guns.py STANDOUT WEAPONS, 1.53.1+, experimental): reward and ex-con finishes, for both
   *  characters, by kit id. `labels`: what Changes shows. */
  standoutWeapons?: { ids: string[]; labels: Record<string, string> };
  /** Ordinary ammo types a character doesn't carry yet, added at a full load (experimental). */
  missingAmmo?: Partial<Record<Who, boolean>>;
  consumables: Partial<Record<Who, boolean>>;
  /** Items to add. gun: for an attachment, camo, finish or kit, the owned gun it goes on. */
  items: Record<string, { owner: Who; item: string; label: string; gun?: string }>;
  /**
   * Saved outfits to copy in (engine outfits.py, 1.56.0): `ids` go into the first free listed outfit slots, up to the
   * game's 10; `clear` lists the outfit slots (8 hex) emptied first; `place` puts an added outfit into one of those
   * cleared slots (a replace).
   */
  outfits: Partial<Record<Who, { ids: string[]; labels: string[]; clear?: string[]; place?: Record<string, string> }>>;
  /**
   * The Outfit editor (engine outfiteditor.py, experimental): per character, outfit slots (8 hex) set to a record of
   * garments ([garment, StateName]) with a label and flag, or null to empty them. `ack` lets through what the engine
   * only warns about (unknown_state, unknown_label); `names` is what the Changes list shows per slot.
   */
  outfitEditor?: Partial<Record<Who, { slots: Record<string, OETarget | null>; ack?: boolean; names?: Record<string, string> }>>;
  /** Wearing now's Take off (engine equip.py with takeOffKept, tested on a PS5 for glasses): pieces the game keeps worn
   *  outside the outfit (a hat, glasses), whose worn mark is cleared. At most 8 per character. `names`: what Changes shows. */
  takeOff?: Partial<Record<Who, { ids: string[]; names: Record<string, string> }>>;
  /** Shop cosmetics (hair, make-up, nails, grillz, tattoos) to take out so a stuck barber / salon / tattoo shop works
   *  again (engine removeItems → items.remove). `items` are the 8-hex ids removable_status listed for that character. */
  removeCosmetics?: Partial<Record<Who, { items: string[]; count: number; byKind?: Record<string, number> }>>;
  /** unseen: a model never seen in a game-written garage (police, emergency, military ...); the engine takes it only with
   *  experimental: true. Older drafts lack the flag, so a missing one counts as unseen. */
  garageAdd: { model: string; label: string; unseen?: boolean; police?: boolean }[];
  /** Cars to take out of the save, by their row GUID ("guid:<16 hex>"). */
  garageRemove?: { id: string; label: string }[];
  /** Take the tracker out of parked cars, by record id (engine garage.py TRACKERS, tested on a PS5). `exp`: a car in a
   *  safehouse's parking, written only with experimental: true (not tested there). */
  garageUntrack?: { key: string; label: string; exp?: boolean }[];
  /** Standout vehicles (engine garage.py STANDOUT VEHICLES, experimental): a whole car from its recipe, into an indoor
   *  spot of a standard garage the save already owns. */
  garageStandouts?: { model: string; preset: string; spot: string; label: string; spotLabel: string; base: string }[];
  /** Cars from vehicle share codes or files (engine vehicleshare.py, experimental): the code, else the car as
   *  /api/garage/import read it from a file, into a free spot or in place of a car (by record id), with an optional plate. */
  /** Aircraft and military vehicles called with ScooterBrothers (engine garage.py, 1.53.0+, experimental): parked in a
   *  road car's inventory slot (slotModel) so the phone lists it under that car's name, spawned from its own record.
   *  standout: an aircraft standout's preset (1.55.0); armed: the build with its weapon mounts (1.54.0). */
  garageCalls?: { id: string; model: string; label: string; slotModel: string; slotLabel: string; spot: string; spotLabel: string; standout?: string; armed?: boolean }[];
  garageShared?: { id: string; code?: string; car?: unknown; spot?: string; replace?: string; plate?: string; label: string; where: string }[];
  /** Unlock tracker removal at mod shops before Randy's Mamba mission (experimental, tested on a PS5). */
  garageTracker?: boolean;
  /** Clear the red tag on cars an editor added (experimental). */
  garageUntag?: boolean;
  /** Upgrades to fit on parked cars, by record id (experimental). */
  garageUpgrades?: Record<string, { key: string; label: string; add: string[] }>;
  /**
   * Visible mods and liveries for parked cars, by record id (engine garage.py MODS, 1.51.0 / 1.55.0; experimental, not
   * tested on a PS5): `set` is {slot suffix: part hex, or null for the model's stock}; `names` is what the Changes list
   * shows for each slot ("Livery: Option 3").
   */
  /** A parked car's mods (engine garage.py MODS): set, the shop's parts per slot (null: stock); swap, parts of other
   *  models (PARTS FROM OTHER CARS, 1.55.0); force, the FORCE override (1.56.0): write the parts even where this model's
   *  data lists no slot or option for them. All experimental. */
  /** A parked police car's lights and siren (engine `sirens`, experimental): only the fields that change; bar null is a
   *  bare roof, sound true adds the model's siren sound part. names: the Changes line per field. */
  garageSirens?: Record<string, { key: string; label: string; bar?: string | null; livery?: string; lights?: string; sound?: true; names: Record<string, string> }>;
  /** A parked car switched to or from its model's police spec (engine `specs`); exp when the engine needs experimental. */
  garageSpecs?: Record<string, { key: string; label: string; police: boolean; exp: boolean }>;
  garageMods?: Record<string, { key: string; label: string; set: Record<string, string | null>; names: Record<string, string>; swap?: Record<string, string>; force?: boolean }>;
  garageGive: { id: string; label: string }[];
  plates: Record<string, { key: string; from: string; to: string; label: string }>;
  world: WorldEdit;
  /** Make the weapon variants the characters own equippable in the weapon locker (engine fixVariants). */
  fixVariants?: boolean;
  completion: Record<string, unknown>;
  completionLabels: Record<string, string>;
  /** What world.teleport is, for the page and Changes: the place's name and where it puts the player. */
  teleportPick?: { kind: 'marker' | 'spot'; id?: string; x: number; y: number; z: number; level: 'street' | 'lowest' | 'upper'; label: string };
  /** Repairs for saves an older bulk edit marked collectibles found in (engine collectibles2 REPAIRS, all experimental):
   *  cards_back with card_sets (CARDS BACK, 1.56.0), hideout_watches (HIDEOUT WATCHES, 1.55.0), wyman_shells (1.55.0).
   *  Sent in the collectibles choice, next to any categories picked. */
  collRepair?: { repair: ('cards_back' | 'hideout_watches' | 'wyman_shells')[]; card_sets: string[] };
  /** Single save values (the engine's Save data edits), keyed by section + path. */
  raw?: Record<string, RawEdit>;
  /** Stat edits from the engine (e.g. /api/stunt-edits), keyed "group:row", with a label for the change list. */
  stats?: Record<string, StatEdit>;
  statsLabel?: string;
};

/** An outfit record the Outfit editor writes: its garments with how each is worn, the outfit's name hash and flag. */
/** allowUnwritten: the slot's "Allow pieces the game hasn't given" (engine outfiteditor.py), for costume pieces a shared outfit holds */
export type OETarget = { kits: [string, string][]; label: string; flag: number; allowUnwritten?: boolean };

export type StatEdit = { group: string; row: number; base: unknown; qual: unknown; owner: unknown; value: unknown; newValue: unknown; label?: string };

/** One value in the save: the engine checks `value` is still what's there, applies its rules, writes `newValue`. */
export type RawEdit = { section: string; path: (string | number)[]; value: string; newValue: number | boolean; label: string; group: string };
export const rawKey = (section: string, path: (string | number)[]) => `${section}|${JSON.stringify(path)}`;

export const emptyDraft = (): Draft => ({
  money: {},
  ammo: {},
  guns: {},
  consumables: {},
  items: {},
  outfits: {},
  garageAdd: [],
  garageGive: [],
  plates: {},
  world: {},
  completion: {},
  completionLabels: {},
});

const strip = (e: ValueEdit) => ({ inv: e.inv, idx: e.idx, value: e.value, newValue: e.newValue, ...(e.stacks ? { stacks: true } : {}) });

export function toPatch(d: Draft, slot: Slot, selectionId?: string) {
  const body: Record<string, unknown> = { slot: slot.file, ...(selectionId ? { selectionId } : {}) };
  body.money = Object.values(d.money).map(strip);
  body.ammo = Object.values(d.ammo).map(strip);
  body.stats = Object.values(d.stats ?? {});
  body.raw = Object.values(d.raw ?? {}).map(({ section, path, value, newValue, label }) => ({ section, path, value, newValue, label }));
  body.world = d.world;
  body.completion = withRepairs(withPermissions(d.completion), d.collRepair);
  const guns: Record<string, unknown> = {};
  const exp: Record<string, string[]> = {};
  const copy: Record<string, string[]> = {};
  for (const w of WHO) {
    const g = d.guns[w];
    if (!g?.ids.length) continue;
    const e = new Set(g.exp ?? []);
    const c = new Set(g.copy ?? []);
    const plain = g.ids.filter((id) => !e.has(id) && !c.has(id));
    if (plain.length) guns[w] = plain;
    if (e.size) exp[w] = [...e];
    if (c.size) copy[w] = [...c];
  }
  if (Object.keys(exp).length) guns.experimental = exp;
  if (Object.keys(copy).length) guns.copy = copy;
  if (d.standoutWeapons?.ids.length) guns.standout = [...d.standoutWeapons.ids].sort();
  body.guns = guns;
  const miss = Object.fromEntries(Object.entries(d.missingAmmo ?? {}).filter(([, v]) => v).map(([k]) => [k, 'all']));
  if (Object.keys(miss).length) body.missingAmmo = miss;
  const cons = Object.fromEntries(Object.entries(d.consumables).filter(([, v]) => v).map(([k]) => [k, 'all']));
  if (Object.keys(cons).length) body.consumables = cons;
  if (d.fixVariants) body.fixVariants = true;
  const items = Object.values(d.items).map(({ owner, item, gun }) => (gun ? { owner, item, gun } : { owner, item }));
  if (items.length) body.items = { add: items };
  const outfits = Object.fromEntries(
    Object.entries(d.outfits)
      .filter(([, v]) => v && (v.ids.length || v.clear?.length))
      .map(([k, v]) => {
        const place = Object.fromEntries(Object.entries(v!.place ?? {}).filter(([id, sl]) => v!.ids.includes(id) && v!.clear?.includes(sl)));
        return [k, v!.clear?.length ? { add: v!.ids, clear: v!.clear, ...(Object.keys(place).length ? { place } : {}) } : v!.ids];
      }),
  );
  if (Object.keys(outfits).length) body.outfits = outfits;
  const oe = Object.fromEntries(
    Object.entries(d.outfitEditor ?? {})
      .filter(([, v]) => v && Object.keys(v.slots).length)
      .map(([k, v]) => [k, { slots: v!.slots, acknowledgeUnverified: !!v!.ack }]),
  );
  if (Object.keys(oe).length) body.outfitEditor = oe;
  const off = Object.entries(d.takeOff ?? {}).filter(([, v]) => v && v.ids.length);
  if (off.length)
    body.equip = Object.fromEntries(off.map(([w, v]) => [w, { equip: [], unequip: v!.ids.map((h) => `0x${h.toUpperCase()}`), addIfMissing: false, acknowledgeUnverified: false, takeOffKept: true }]));
  const rc = Object.entries(d.removeCosmetics ?? {}).filter(([, v]) => v && v.items.length);
  if (rc.length) body.removeItems = { remove: rc.flatMap(([w, v]) => v!.items.map((item) => ({ owner: w, item }))) };
  const removes = d.garageRemove ?? [];
  const upgrades = Object.values(d.garageUpgrades ?? {}).filter((u) => u.add.length);
  const mods = Object.values(d.garageMods ?? {}).filter((m) => Object.keys(m.set).length);
  // a slot is either the shop's pick or another car's part, never both (mod_slot_twice)
  const swaps = Object.values(d.garageMods ?? {})
    .map((m) => ({ key: m.key, set: Object.fromEntries(Object.entries(m.swap ?? {}).filter(([sl]) => !(sl in m.set))) }))
    .filter((m) => Object.keys(m.set).length);
  const untrack = d.garageUntrack ?? [];
  const sirens = Object.values(d.garageSirens ?? {})
    .map(({ key, bar, livery, lights, sound }) => ({ key, ...(bar !== undefined ? { bar } : {}), ...(livery ? { livery } : {}), ...(lights ? { lights } : {}), ...(sound ? { sound } : {}) }))
    .filter((x) => Object.keys(x).length > 1);
  const specs = Object.values(d.garageSpecs ?? {});
  const standouts = d.garageStandouts ?? [];
  const shared = d.garageShared ?? [];
  const calls = d.garageCalls ?? [];
  if (calls.length || shared.length || standouts.length || d.garageAdd.length || d.garageGive.length || Object.keys(d.plates).length || removes.length || d.garageUntag || upgrades.length || mods.length || swaps.length || sirens.length || specs.length || untrack.length || d.garageTracker) {
    body.garage = {
      // the standouts first: each names its spot, and an add without one takes the first free spot, so it never takes theirs
      add: [
        ...standouts.map((s) => ({ model: s.model, standout: s.preset, spot: s.spot, record: 'donor' })),
        ...calls.map((c) => ({ model: c.model, slotModel: c.slotModel, spot: c.spot, record: 'donor', ...(c.standout ? { standout: c.standout } : {}), ...(c.armed ? { armed: true } : {}) })),
        ...d.garageAdd.map((a) => ({ model: a.model, ...(a.police ? { police: true } : {}) })),
      ],
      ...(removes.length ? { remove: removes.map((r) => r.id) } : {}),
      ...(d.garageUntag ? { untag: 'all' } : {}),
      ...(upgrades.length ? { upgrades: upgrades.map(({ key, add }) => ({ key, add })) } : {}),
      ...(mods.length ? { mods: mods.map(({ key, set, force }) => ({ key, set, ...(force ? { force: true } : {}) })) } : {}),
      ...(swaps.length ? { partSwaps: swaps } : {}),
      ...(sirens.length ? { sirens } : {}),
      // the spec switch goes last on a car (the engine applies it after that car's other edits)
      ...(specs.length ? { specs: specs.map(({ key, police }) => ({ key, police })) } : {}),
      ...(untrack.length ? { untrack: untrack.map((u) => u.key) } : {}),
      ...(d.garageTracker ? { tracker: true } : {}),
      ...(shared.length
        ? { shared: shared.map((x) => ({ ...(x.code ? { code: x.code } : { car: x.car }), ...(x.replace ? { replace: x.replace } : { spot: x.spot }), ...(x.plate ? { plate: x.plate } : {}) })) }
        : {}),
      ...(d.garageGive.length ? { properties: { give: d.garageGive.map((g) => g.id), ledger: true } } : {}),
      ...(Object.keys(d.plates).length ? { plates: Object.values(d.plates).map(({ key, from, to }) => ({ key, from, to })) } : {}),
      experimental: calls.length > 0 || shared.length > 0 || standouts.length > 0 || d.garageAdd.some((a) => a.unseen !== false || a.police) || !!d.garageUntag || upgrades.length > 0 || mods.length > 0 || swaps.length > 0 || sirens.length > 0 || specs.some((x) => x.exp) || untrack.some((u) => u.exp) || !!d.garageTracker,
      ...(isAutosave(slot) ? { autosave: true } : {}),
    };
  }
  return body;
}

/** activities2.py refuses (save_unverified) Bret's decks, the VC line, and 'full' on an inferred line unless unverified_ok
 *  is set. Picks kept from older versions lack the flag, so it is worked out again here from what the pick asks for. */
const VERIFIED_LINES = new Set(['videogames', 'shootingranges']);
const REPAIR_EXP = { cards_back: 'cardsback', hideout_watches: 'hideoutwatches', wyman_shells: 'wymanshells' } as const;
/** The repairs go in the collectibles choice: alone ({categories: []}) or next to the categories picked. */
function withRepairs(c: Record<string, unknown>, r: Draft['collRepair']) {
  const repair = (r?.repair ?? []).filter((x) => x !== 'cards_back' || r!.card_sets.length);
  if (!repair.length) return c;
  const cur = (c.collectibles ?? { categories: [] }) as { categories?: string[]; experimental?: string[] };
  return {
    ...c,
    collectibles: {
      ...cur,
      repair,
      experimental: [...new Set([...(cur.experimental ?? []), ...repair.map((x) => REPAIR_EXP[x])])],
      ...(repair.includes('cards_back') ? { card_sets: r!.card_sets } : {}),
    },
  };
}

function withPermissions(c: Record<string, unknown>) {
  const a = c.activities2 as { lines?: unknown; level?: Record<string, string>; unverified_ok?: boolean } | undefined;
  if (!a || !Array.isArray(a.lines)) return c;
  const lines = a.lines as string[];
  const needs = lines.some((k) => k === 'bret' || k === 'vc' || (a.level?.[k] === 'full' && !VERIFIED_LINES.has(k)));
  return needs && !a.unverified_ok ? { ...c, activities2: { ...a, unverified_ok: true } } : c;
}

export type Line = { group: string; label: string; value: string; remove: (d: Draft) => Draft };

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
export const money = (n: number | undefined | null) => (n == null ? '—' : usd.format(n));

const LEVEL_NAME: Record<LevelKey, string> = { muscle: 'Strength', cardio: 'Cardio', focus: 'Focus' };
export const levelName = (k: LevelKey) => LEVEL_NAME[k];

/** One readable line per change, each able to undo itself. */
export function lines(d: Draft): Line[] {
  const out: Line[] = [];
  for (const [k, e] of Object.entries(d.money))
    out.push({ group: 'Money', label: e.label, value: money(e.newValue), remove: (x) => ({ ...x, money: omit(x.money, k) }) });
  for (const [k, e] of Object.entries(d.ammo))
    out.push({ group: 'Ammo', label: e.label, value: `${e.newValue}`, remove: (x) => ({ ...x, ammo: omit(x.ammo, k) }) });
  for (const w of WHO) {
    const g = d.guns[w];
    if (g?.ids.length)
      out.push({ group: 'Weapons', label: `${whoName(w)} · guns`, value: `+${g.ids.length}`, remove: (x) => ({ ...x, guns: { ...x.guns, [w]: undefined } }) });
    if (d.missingAmmo?.[w])
      out.push({ group: 'Weapons', label: `${whoName(w)} · missing ammo types (experimental)`, value: 'Add', remove: (x) => ({ ...x, missingAmmo: { ...x.missingAmmo, [w]: false } }) });
    if (d.consumables[w])
      out.push({ group: 'Weapons', label: `${whoName(w)} · consumables`, value: 'Fill up', remove: (x) => ({ ...x, consumables: { ...x.consumables, [w]: false } }) });
    const o = d.outfits[w];
    if (o && (o.ids.length || o.clear?.length))
      out.push({
        group: 'Wardrobe',
        label: `${whoName(w)} · outfits`,
        value: [
          o.clear?.length ? `Empty ${o.clear.length} slot${o.clear.length === 1 ? '' : 's'}` : '',
          o.ids.length ? `add ${o.labels.join(', ')}` : '',
        ]
          .filter(Boolean)
          .join(', then ')
          .replace(/^add /, 'Add '),
        remove: (x) => ({ ...x, outfits: { ...x.outfits, [w]: undefined } }) });
    const rc = d.removeCosmetics?.[w];
    if (rc && rc.items.length)
      out.push({
        group: 'Wardrobe',
        label: `${whoName(w)} · fix stuck hair/make-up/tattoo shop`,
        value: `Remove ${rc.count} item${rc.count === 1 ? '' : 's'}`,
        remove: (x) => ({ ...x, removeCosmetics: { ...x.removeCosmetics, [w]: undefined } }),
      });
  }
  const itemCount: Partial<Record<Who, number>> = {};
  const partCount: Partial<Record<Who, number>> = {};
  for (const i of Object.values(d.items)) {
    const c = i.gun ? partCount : itemCount;
    c[i.owner] = (c[i.owner] ?? 0) + 1;
  }
  for (const w of WHO)
    if (partCount[w])
      out.push({
        group: 'Weapons',
        label: `${whoName(w)} · attachments and kits`,
        value: `+${partCount[w]}`,
        remove: (x) => ({ ...x, items: Object.fromEntries(Object.entries(x.items).filter(([, v]) => v.owner !== w || !v.gun)) }),
      });
  for (const w of WHO)
    if (itemCount[w])
      out.push({
        group: 'Wardrobe',
        label: `${whoName(w)} · clothes and gear`,
        value: `+${itemCount[w]}`,
        remove: (x) => ({ ...x, items: Object.fromEntries(Object.entries(x.items).filter(([, v]) => v.owner !== w || !!v.gun)) }),
      });
  for (const w of WHO)
    for (const [sl, t] of Object.entries(d.outfitEditor?.[w]?.slots ?? {}))
      out.push({
        group: 'Wardrobe',
        label: `${whoName(w)} · Outfit editor (experimental)`,
        value: d.outfitEditor?.[w]?.names?.[sl] ?? (t ? `${t.kits.length} pieces` : 'Emptied'),
        remove: (x) => {
          const cur = x.outfitEditor?.[w];
          if (!cur) return x;
          const slots = { ...cur.slots };
          delete slots[sl];
          return { ...x, outfitEditor: { ...x.outfitEditor, [w]: Object.keys(slots).length ? { ...cur, slots } : undefined } };
        },
      });
  for (const w of WHO)
    for (const h of d.takeOff?.[w]?.ids ?? [])
      out.push({
        group: 'Wardrobe',
        label: `${whoName(w)} · Take off`,
        value: d.takeOff?.[w]?.names[h] ?? h,
        remove: (x) => {
          const cur = x.takeOff?.[w];
          if (!cur) return x;
          const ids = cur.ids.filter((y) => y !== h);
          return { ...x, takeOff: { ...x.takeOff, [w]: ids.length ? { ...cur, ids } : undefined } };
        },
      });
  if (d.standoutWeapons?.ids.length)
    out.push({
      group: 'Weapons',
      label: 'Standout weapons (experimental)',
      value: d.standoutWeapons.ids.map((id) => d.standoutWeapons!.labels[id] ?? id).join(', '),
      remove: (x) => ({ ...x, standoutWeapons: undefined }),
    });
  if (d.fixVariants) out.push({ group: 'Weapons', label: 'Weapon variants', value: 'Make equippable', remove: (x) => ({ ...x, fixVariants: undefined }) });
  d.garageAdd.forEach((a) =>
    out.push({ group: 'Garage', label: a.unseen || a.police ? 'Add car (experimental)' : 'Add car', value: a.police ? `${a.label}, police look` : a.label, remove: (x) => ({ ...x, garageAdd: x.garageAdd.filter((y) => y.model !== a.model) }) }),
  );
  for (const r of d.garageRemove ?? [])
    out.push({ group: 'Garage', label: 'Remove car', value: r.label, remove: (x) => ({ ...x, garageRemove: (x.garageRemove ?? []).filter((y) => y.id !== r.id) }) });
  if (d.garageUntag) out.push({ group: 'Garage', label: 'Red tag (experimental)', value: 'Clear', remove: (x) => ({ ...x, garageUntag: undefined }) });
  for (const [k, u] of Object.entries(d.garageUpgrades ?? {}))
    if (u.add.length)
      out.push({ group: 'Garage', label: `Upgrades · ${u.label}`, value: u.add.join(', '), remove: (x) => ({ ...x, garageUpgrades: omit(x.garageUpgrades ?? {}, k) }) });
  for (const c of d.garageCalls ?? [])
    out.push({
      group: 'Garage',
      label: 'Call with ScooterBrothers (experimental)',
      value: `${c.label}${c.armed ? ' (armed)' : ''} as ${c.slotLabel} → ${c.spotLabel}`,
      remove: (y) => ({ ...y, garageCalls: (y.garageCalls ?? []).filter((z) => z.id !== c.id) }),
    });
  for (const x of d.garageShared ?? [])
    out.push({ group: 'Garage', label: 'Add shared car (experimental)', value: `${x.label} → ${x.where}${x.plate ? `, plate ${x.plate}` : ''}`, remove: (y) => ({ ...y, garageShared: (y.garageShared ?? []).filter((z) => z.id !== x.id) }) });
  for (const s of d.garageStandouts ?? [])
    out.push({ group: 'Garage', label: 'Add standout (experimental)', value: `${s.label} → ${s.spotLabel}`, remove: (x) => ({ ...x, garageStandouts: (x.garageStandouts ?? []).filter((y) => y.spot !== s.spot) }) });
  for (const u of d.garageUntrack ?? [])
    out.push({ group: 'Garage', label: u.exp ? 'Remove tracker (experimental)' : 'Remove tracker', value: u.label, remove: (x) => ({ ...x, garageUntrack: (x.garageUntrack ?? []).filter((y) => y.key !== u.key) }) });
  if (d.garageTracker) out.push({ group: 'Garage', label: 'Tracker removal (experimental)', value: 'Unlock at mod shops', remove: (x) => ({ ...x, garageTracker: undefined }) });
  for (const [k, x] of Object.entries(d.garageSirens ?? {}))
    out.push({ group: 'Garage', label: `Lights and siren (experimental) · ${x.label}`, value: Object.values(x.names).join(', '), remove: (y) => ({ ...y, garageSirens: omit(y.garageSirens ?? {}, k) }) });
  for (const [k, x] of Object.entries(d.garageSpecs ?? {}))
    out.push({
      group: 'Garage',
      label: `${x.exp ? 'Police spec (experimental)' : 'Police spec'} · ${x.label}`,
      value: x.police ? 'Put on the police spec' : 'Back to its normal spec',
      remove: (y) => ({ ...y, garageSpecs: omit(y.garageSpecs ?? {}, k) }),
    });
  for (const [k, m] of Object.entries(d.garageMods ?? {})) {
    if (Object.keys(m.set).length)
      out.push({
        group: 'Garage',
        label: `Mods (experimental${m.force ? ', forced' : ''}) · ${m.label}`,
        value: Object.keys(m.set).map((sl) => m.names[sl] ?? sl).join(', '),
        remove: (x) => {
          const cur = x.garageMods?.[k];
          if (!cur) return x;
          const rest = { ...cur, set: {}, names: Object.fromEntries(Object.entries(cur.names).filter(([sl]) => sl in (cur.swap ?? {}))), force: undefined };
          return { ...x, garageMods: Object.keys(rest.swap ?? {}).length ? { ...x.garageMods, [k]: rest } : omit(x.garageMods ?? {}, k) };
        },
      });
    const sw = Object.keys(m.swap ?? {}).filter((sl) => !(sl in m.set));
    if (sw.length)
      out.push({
        group: 'Garage',
        label: `Parts from other cars (experimental) · ${m.label}`,
        value: sw.map((sl) => m.names[sl] ?? sl).join(', '),
        remove: (x) => {
          const cur = x.garageMods?.[k];
          if (!cur) return x;
          const rest = { ...cur, swap: undefined, names: Object.fromEntries(Object.entries(cur.names).filter(([sl]) => sl in cur.set)) };
          return { ...x, garageMods: Object.keys(rest.set).length ? { ...x.garageMods, [k]: rest } : omit(x.garageMods ?? {}, k) };
        },
      });
  }
  for (const g of d.garageGive)
    out.push({ group: 'Garage', label: 'Get property', value: g.label, remove: (x) => ({ ...x, garageGive: x.garageGive.filter((y) => y.id !== g.id) }) });
  for (const [k, p] of Object.entries(d.plates))
    out.push({ group: 'Garage', label: `Plate · ${p.label}`, value: p.to, remove: (x) => ({ ...x, plates: omit(x.plates, k) }) });

  const w = d.world;
  const setW = (x: Draft, wk: keyof WorldEdit) => ({ ...x, world: omit(x.world as Record<string, unknown>, wk) as WorldEdit });
  for (const who of WHO) {
    const lv = w.levels?.[who];
    if (lv)
      for (const [k, v] of Object.entries(lv))
        out.push({
          group: 'Character',
          label: `${whoName(who)} · ${levelName(k as LevelKey)}`,
          value: `Level ${(v as number) + 1}`,
          remove: (x) => ({ ...x, world: { ...x.world, levels: { ...x.world.levels, [who]: omit(x.world.levels?.[who] ?? {}, k) } } }),
        });
    const gr = w.growth?.[who];
    if (gr)
      for (const [k, v] of Object.entries(gr))
        out.push({
          group: 'Character',
          label: `${whoName(who)} · ${GROWTH_NAME[k as GrowthKey]} bar`,
          value: `${v}`,
          remove: (x) => ({ ...x, world: { ...x.world, growth: { ...x.world.growth, [who]: omit(x.world.growth?.[who] ?? {}, k) } } }),
        });
    if (w[who]?.skills)
      out.push({ group: 'Character', label: `${whoName(who)} · skills`, value: `${w[who]!.skills}`, remove: (x) => ({ ...x, world: { ...x.world, [who]: { ...x.world[who], skills: undefined } } }) });
    if (w[who]?.meter)
      out.push({ group: 'Character', label: `${whoName(who)} · special meter`, value: 'Full', remove: (x) => ({ ...x, world: { ...x.world, [who]: { ...x.world[who], meter: undefined } } }) });
    if (w[who]?.profile != null)
      out.push({ group: 'Character', label: `${whoName(who)} · criminal profile${who === 'lucia' ? ' (experimental)' : ''}`, value: `${w[who]!.profile}`, remove: (x) => ({ ...x, world: { ...x.world, [who]: { ...x.world[who], profile: undefined } } }) });
    if (w[who]?.vest)
      out.push({ group: 'Character', label: `${whoName(who)} · vest armour`, value: 'Full', remove: (x) => ({ ...x, world: { ...x.world, [who]: { ...x.world[who], vest: undefined } } }) });
    if (w[who]?.wearVest)
      out.push({ group: 'Character', label: `${whoName(who)} · vest`, value: 'Put on', remove: (x) => ({ ...x, world: { ...x.world, [who]: { ...x.world[who], wearVest: undefined } } }) });
    if (w[who]?.removeVest)
      out.push({ group: 'Character', label: `${whoName(who)} · body armour`, value: 'Remove', remove: (x) => ({ ...x, world: { ...x.world, [who]: { ...x.world[who], removeVest: undefined } } }) });
  }
  if (w.health) out.push({ group: 'Character', label: 'Health', value: `${w.health}`, remove: (x) => setW(x, 'health') });
  if (w.armour) out.push({ group: 'Character', label: 'Armour', value: 'Full', remove: (x) => setW(x, 'armour') });
  if (w.time) out.push({ group: 'World', label: 'Time of day', value: `${pad(w.time.hour)}:${pad(w.time.minute)}`, remove: (x) => setW(x, 'time') });
  if (w.relationship != null) out.push({ group: 'Character', label: 'Jason and Lucia · relationship', value: `${w.relationship}`, remove: (x) => setW(x, 'relationship') });
  if (w.relationshipForce) out.push({ group: 'Character', label: 'Jason and Lucia · relationship (experimental)', value: 'Unlock and max out', remove: (x) => setW(x, 'relationshipForce') });
  if (w.fog) out.push({ group: 'World', label: 'Map', value: 'Reveal all', remove: (x) => setW(x, 'fog') });
  if (w.teleport) {
    const t = d.teleportPick;
    out.push({
      group: 'Teleport',
      label: 'Load-in position (experimental)',
      value: t ? `${t.label} (${[t.x, t.y, t.z].map((v) => v.toFixed(1)).join(', ')})` : 'A place on the map',
      remove: (x) => ({ ...setW(x, 'teleport'), teleportPick: undefined }),
    });
  }
  for (const k of Object.keys(d.completion))
    out.push({
      group: 'Completion',
      label: d.completionLabels[k] ?? (k === 'stuntDiscovery' ? 'Stunt jumps discovered' : k),
      value: k === 'missedEvents' ? 'Re-offer' : k === 'storyFixes' ? 'Fix' : k === 'heistPrep' ? 'Add' : k === 'hideoutWatches' ? 'Take the watches out' : 'Complete',
      remove: (x) => ({ ...x, completion: omit(x.completion, k) }),
    });
  const REPAIR_LINE = {
    cards_back: (n: number) => `Collectible cards put back on the map: ${n} ${n === 1 ? 'set' : 'sets'}`,
    hideout_watches: () => 'Hideout watches marked found by a bulk edit, back to not found',
    wyman_shells: () => 'Wyman’s shells marked found by a bulk edit, back to not found',
  };
  for (const r of d.collRepair?.repair ?? [])
    if (r !== 'cards_back' || d.collRepair!.card_sets.length)
      out.push({
        group: 'Completion',
        label: 'Repair (experimental)',
        value: REPAIR_LINE[r](d.collRepair!.card_sets.length),
        remove: (x) => {
          const rest = (x.collRepair?.repair ?? []).filter((y) => y !== r);
          return { ...x, collRepair: rest.length ? { repair: rest, card_sets: r === 'cards_back' ? [] : (x.collRepair?.card_sets ?? []) } : undefined };
        },
      });
  if (d.stats && Object.keys(d.stats).length)
    out.push({
      group: 'Completion',
      label: d.statsLabel ?? 'Stats',
      value: (n => `${n} ${n === 1 ? 'value' : 'values'}`)(Object.keys(d.stats).length),
      remove: (x) => {
        const { stuntDiscovery: _, ...completion } = x.completion;
        return { ...x, stats: {}, statsLabel: undefined, completion };
      },
    });
  for (const [k, r] of Object.entries(d.raw ?? {}))
    out.push({
      group: r.group,
      label: r.label,
      value: typeof r.newValue === 'boolean' ? (r.newValue ? 'On' : 'Off') : String(Math.round(r.newValue * 100) / 100),
      remove: (x) => ({ ...x, raw: omit(x.raw ?? {}, k) }),
    });
  return out;
}

/** Add or replace single save values in a draft (identical new and old values are dropped). */
export function withRaw(d: Draft, edits: RawEdit[]): Draft {
  const raw = { ...(d.raw ?? {}) };
  for (const e of edits) {
    const k = rawKey(e.section, e.path);
    if (String(e.newValue) === e.value || (typeof e.newValue === 'number' && Number(e.value) === e.newValue)) delete raw[k];
    else raw[k] = e;
  }
  return { ...d, raw };
}

export const GROWTH_NAME: Record<GrowthKey, string> = {
  healthmax: 'Health',
  staminamax: 'Stamina',
  meleestaminamax: 'Melee stamina',
  specialabilitymax: 'Focus',
};

const pad = (n: number) => String(n).padStart(2, '0');

function omit<T extends Record<string, unknown>>(o: T, k: string): T {
  const { [k]: _, ...rest } = o;
  return rest as T;
}

/** The garage spots this draft's picks name: standouts, calls and shared cars (each spot holds one car). */
export const pickedSpots = (d: Draft) =>
  new Set([...(d.garageStandouts ?? []).map((x) => x.spot), ...(d.garageCalls ?? []).map((x) => x.spot), ...(d.garageShared ?? []).flatMap((x) => (x.spot ? [x.spot] : []))]);
