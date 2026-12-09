import { ArrowRight, Box, Car, Gauge, Lock, Palette, Sparkles, Tag, Undo2, Wrench, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Car3D } from '../../components/Car3D';
import { Button } from '../../components/ui';
import { cn } from '../../lib/cn';
import type { Draft } from '../../lib/draft';
import { use3D } from '../../lib/models3d';
import { api } from '../../lib/sg';
import { ExperimentalTag, Explain, Section } from './common';
import { PartSwap } from './PartSwap';

/** One mod slot of a model (engine garage.py _mod_catalogue): parts as 8 hex, `stock` the configurations' own. */
export type ModSlot = { slot: string; hash: string; label: string; stock: string[]; options: string[]; nullable: boolean; new?: boolean; model3d?: boolean };
export type ModsCatalogue = {
  experimental: boolean;
  tested: boolean;
  note: string;
  newNote?: string;
  slots: { slot: string; hash: string; label: string; new?: boolean }[];
  models: Record<string, ModSlot[]>;
  names?: Record<string, string>;
  groups?: Record<string, string>;
};
/** What the editor reads of a car (GET /api/garage vehicles). */
export type ModCar = {
  model: string | null;
  label: string;
  where: string;
  key: string | null;
  property?: string | null;
  spot?: number | null;
  modEdit?: boolean;
  modWhy?: string | null;
  mods?: { words: string[]; slots: Record<string, { part: string | null; item: string | null; locked: boolean; other?: string }> } | null;
};

const EXP = 'Writing mods and liveries into a save is experimental and not tested on a PS5 yet. Keep a backup of the save.';
const WHY: Record<string, string> = {
  not_parked: 'This car isn’t parked in a garage spot, so its mods can’t be changed here. Park it in a garage spot in the game, save, then open the save here again.',
  no_record: 'This car has no record yet, so there is nothing to write its mods into. Call it once in the game and park it in a garage.',
  shared: 'Another car shares this car’s record, so its mods are left alone.',
  street_record: 'The game holds this car’s record in its street form, so its mods are left alone. Park it in a garage in the game and save.',
  layout: 'This car’s record doesn’t look the way Save Garage expects, so its mods are left alone.',
  no_slots: 'The game has no mod slots for this model.',
};
// the shop's part groups, as upstream's Mod shop lists them (ui/app.js GE_GROUPS, 1.55.0)
const GROUPS: [string, string[], LucideIcon][] = [
  ['Wheels', ['rims', 'wheel_rim_size', 'tyres', 'respray_wheel_brake_caliper'], Gauge],
  ['Front and back', ['bumper_f', 'bumper_r', 'splitter', 'diffuser', 'grille', 'spoiler'], Car],
  ['Sides and body', ['skirts', 'skirt_splitter', 'wing_l', 'wing_r', 'mirrors', 'body_kit', 'chassis'], Car],
  ['Hood and roof', ['bonnet', 'bonnet_catches', 'intakes', 'roof', 'roof_attachments', 'lights_roof', 'aerials'], Car],
  ['Exhaust and truck bed', ['exhaust', 'truckbed_accessories', 'respray_ext_bedliner', 'towing'], Wrench],
  ['Part finishes', ['respray_ext_bumper_f', 'respray_ext_bumper_r', 'respray_ext_bonnet', 'respray_ext_mirrors', 'respray_ext_trim1', 'respray_ext_roof', 'respray_ext_spoiler_body', 'respray_eng_exh_tips', 'respray_int_stitching'], Palette],
  ['Lights and flames', ['light_tint_front', 'exhaust_vfx'], Sparkles],
  ['Plate parts', ['plate_front_rear', 'plate_base', 'plate_position'], Tag],
  ['Engine and drivetrain', ['engine', 'transmission', 'boost'], Gauge],
];
// a rim's wheel type is its group (rim_<type>_<NNN>); the universal rims are Standard
const WHEEL_TYPES: [string, string][] = [
  ['highend', 'High end'], ['street', 'Street'], ['race', 'Race'], ['muscle', 'Muscle'], ['lowrider', 'Lowrider'], ['donk', 'Donk'], ['hotrod', 'Hot rod'],
  ['offroad', 'Off-road'], ['retro', 'Retro'], ['uni', 'Standard'], ['motorbike_sports', 'Sports bike'], ['motorbike_street', 'Street bike'],
  ['motorbike_custom', 'Custom bike'], ['motorbike_classic', 'Classic bike'], ['motorbike_offroad', 'Off-road bike'], ['motorbike_scooter', 'Scooter'],
  ['serv911', 'Police'], ['industrial', 'Industrial rims'], ['quad', 'Quad'], ['misc', 'Other'],
];
const wheelType = (g: string | null | undefined) => (g == null ? '' : g.startsWith('uni_') ? 'uni' : g);

/** joaat, the game's name hash: a slot's name to the hash the 3D assets key it by. */
export function joaat(t: string): string {
  let h = 0;
  for (const ch of t.toLowerCase()) {
    h = (h + ch.charCodeAt(0)) >>> 0;
    h = (h + (h << 10)) >>> 0;
    h = (h ^ (h >>> 6)) >>> 0;
  }
  h = (h + (h << 3)) >>> 0;
  h = (h ^ (h >>> 11)) >>> 0;
  h = (h + (h << 15)) >>> 0;
  return h.toString(16).padStart(8, '0');
}

type Picks = Record<string, string | null>;
type ModEntry = NonNullable<Draft['garageMods']>[string];
/** the car's entry kept while it holds a shop pick, a part of another car or Force, else dropped */
const keep = (all: Draft['garageMods'], key: string, e: ModEntry): Draft['garageMods'] => {
  const x = { ...all };
  const swap = e.swap && Object.keys(e.swap).length ? e.swap : undefined;
  if (Object.keys(e.set).length || swap || e.force) x[key] = { ...e, swap, force: e.force || undefined };
  else delete x[key];
  return x;
};
type Opt = { p: string; i: number; name: string | null; type: string };
// the 3D view is opened once per run on a click (the models list is about 24 MB), then stays open
let opened = false;
const extra: { models: Record<string, ModSlot[]>; names: Record<string, string>; groups: Record<string, string> } = { models: {}, names: {}, groups: {} };

/**
 * The Garage's 3D editor (upstream's Mod shop, ui/app.js geEditor, 1.51.0 to 1.55.0): the save's cars as a strip of
 * cards, the picked car in 3D, and its mod slots, one part per slot, from the game's own parts for the model (engine
 * garage.py MODS). A parked car's picks go into the draft as the engine's `mods` edit, only with Experimental on
 * (writing them isn't tested on a PS5); with it off, or for a car that can't take them, parts are only tried on in 3D.
 */
export function ModShop({
  cars,
  catalogue,
  draft,
  setDraft,
  safe,
  thumb,
  whereText,
}: {
  cars: ModCar[];
  catalogue: ModsCatalogue | undefined;
  draft: Draft;
  setDraft: (f: (d: Draft) => Draft) => void;
  safe: boolean;
  thumb: (c: ModCar) => ReactNode;
  whereText: (c: ModCar) => string;
}) {
  const list = useMemo(() => cars.filter((c) => c.model), [cars]);
  // the first car whose mods can be changed, else the first car
  const [sel, setSel] = useState(() => Math.max(0, list.findIndex((c) => c.modEdit)));
  const [cfg, setCfg] = useState<Record<number, string>>({});
  const [tried, setTried] = useState<Record<number, Picks>>({});
  const [wt, setWt] = useState<Record<string, string>>({});
  const [show3d, setShow3d] = useState(opened);
  const [missing, setMissing] = useState<string[]>([]);
  const [, setFetched] = useState(0);
  const m3 = use3D(show3d);
  const [g3, setG3] = useState<typeof import('@sg-ui/garage3d.js') | null>(null);
  useEffect(() => {
    if (show3d && !g3) void import('@sg-ui/garage3d.js').then(setG3);
  }, [show3d, g3]);

  const i = Math.min(sel, Math.max(0, list.length - 1));
  const car = list[i];
  const model = car?.model ?? '';
  const slots = catalogue?.models[model] ?? extra.models[model] ?? null;
  // a model the save's own catalogue leaves out (a car without a record): its slots from /api/garage/mods
  useEffect(() => {
    if (!model || slots || extra.models[model]) return;
    let live = true;
    api<ModsCatalogue>(`/api/garage/mods?model=${encodeURIComponent(model)}`)
      .then((r) => {
        extra.models[model] = r?.models?.[model] ?? [];
        Object.assign(extra.names, r?.names ?? {});
        Object.assign(extra.groups, r?.groups ?? {});
      })
      .catch(() => (extra.models[model] = []))
      .finally(() => live && setFetched((n) => n + 1));
    return () => {
      live = false;
    };
  }, [model, slots]);

  if (!list.length) return null;
  const nameOf = (p: string) => catalogue?.names?.[p] ?? extra.names[p] ?? null;
  const groupOf = (p: string) => catalogue?.groups?.[p] ?? extra.groups[p] ?? null;
  const writes = (c: ModCar) => !safe && !!c.modEdit && !!c.key;
  const picksOf = (c: ModCar, at: number): Picks => (writes(c) ? (draft.garageMods?.[c.key!]?.set ?? {}) : (tried[at] ?? {}));
  const nowOf = (sl: string) => car.mods?.slots?.[sl]?.part ?? null;
  const picks = picksOf(car, i);
  const has = (sl: string) => Object.prototype.hasOwnProperty.call(picks, sl);
  const curOf = (sl: string) => (has(sl) ? picks[sl] : nowOf(sl));
  const gv = m3.state === 'ready' && model ? (m3.m.vehicles[model] ?? null) : null;

  // a slot's options as the shop lists them: the game's names (a repeat numbered), named first in natural order
  const coll = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
  const optionsOf = (sl: ModSlot): Opt[] => {
    const seen: Record<string, number> = {};
    return sl.options
      .map((p, k) => {
        const n = nameOf(p);
        if (n) seen[n] = (seen[n] ?? 0) + 1;
        return { p, i: k, name: n ? (seen[n] > 1 ? `${n} (${seen[n]})` : n) : null, type: wheelType(groupOf(p)) };
      })
      .sort((a, b) => Number(!a.name) - Number(!b.name) || (a.name && b.name ? coll.compare(a.name, b.name) : 0) || a.i - b.i);
  };
  const partName = (sl: ModSlot, p: string | null) => {
    if (p == null) return 'Stock';
    const o = optionsOf(sl).find((x) => x.p === p);
    if (o) return o.name ?? `Option ${o.i + 1}`;
    if (car.mods?.slots?.[sl.slot]?.other) return 'A part from another car';
    return p === nowOf(sl.slot) ? 'Its current part (not in the game’s list for this model)' : 'A part not in the list';
  };

  const pick = (sl: ModSlot, p: string | null) => {
    const same = p === nowOf(sl.slot);
    if (!writes(car)) {
      setTried((t) => {
        const x = { ...(t[i] ?? {}) };
        if (same) delete x[sl.slot];
        else x[sl.slot] = p;
        return { ...t, [i]: x };
      });
      return;
    }
    const key = car.key!;
    setDraft((d) => {
      const cur = d.garageMods?.[key] ?? { key, label: car.label, set: {}, names: {} };
      const set = { ...cur.set };
      const names = { ...cur.names };
      // a shop pick takes the slot from a part of another car (one part per slot)
      const swap = { ...(cur.swap ?? {}) };
      delete swap[sl.slot];
      if (same) {
        delete set[sl.slot];
        delete names[sl.slot];
      } else {
        set[sl.slot] = p;
        names[sl.slot] = `${sl.label}: ${partName(sl, p)}`;
      }
      return { ...d, garageMods: keep(d.garageMods, key, { ...cur, set, names, swap }) };
    });
  };
  // a part of another model in a slot (PartSwap), or null to take it off
  const swapPick = (slot: string, slotLabel: string, p: string | null, name: string) => {
    if (!writes(car)) return;
    const key = car.key!;
    setDraft((d) => {
      const cur = d.garageMods?.[key] ?? { key, label: car.label, set: {}, names: {} };
      const set = { ...cur.set };
      const names = { ...cur.names };
      const swap = { ...(cur.swap ?? {}) };
      delete set[slot];
      if (p) {
        swap[slot] = p;
        names[slot] = `${slotLabel}: ${name}`;
      } else {
        delete swap[slot];
        delete names[slot];
      }
      return { ...d, garageMods: keep(d.garageMods, key, { ...cur, set, names, swap }) };
    });
  };
  const setForce = (on: boolean) => {
    if (!writes(car)) return;
    const key = car.key!;
    setDraft((d) => {
      const cur = d.garageMods?.[key] ?? { key, label: car.label, set: {}, names: {} };
      return { ...d, garageMods: keep(d.garageMods, key, { ...cur, force: on || undefined }) };
    });
  };
  const undo = () => {
    if (!writes(car)) setTried((t) => ({ ...t, [i]: {} }));
    else
      setDraft((d) => {
        const all = { ...d.garageMods };
        delete all[car.key!];
        return { ...d, garageMods: all };
      });
  };

  // the mods to show, keyed as the 3D assets key them ({slot hash: part}): the car's record, then the picks
  const hashOf = (sl: string) => slots?.find((x) => x.slot === sl)?.hash ?? catalogue?.slots.find((x) => x.slot === sl)?.hash ?? joaat(sl);
  const view: Record<string, string> = {};
  for (const [sl, x] of Object.entries(car.mods?.slots ?? {})) if (x?.part && !x.other) view[hashOf(sl)] = x.part;
  for (const [sl, p] of Object.entries(picks)) {
    if (p) view[hashOf(sl)] = p;
    else delete view[hashOf(sl)];
  }
  const swapped = writes(car) ? (draft.garageMods?.[car.key!]?.swap ?? {}) : {};
  for (const [sl, p] of Object.entries(swapped)) view[hashOf(sl)] = p;
  const forced = writes(car) && !!draft.garageMods?.[car.key!]?.force;
  const nPicked = Object.keys(picks).length + Object.keys(swapped).length;
  const why = !car.modEdit ? (WHY[car.modWhy ?? ''] ?? 'This car’s mods can’t be changed.') : '';
  const pickedMissing = missing.filter((p) => Object.values(picks).includes(p));

  const slotRow = (sl: ModSlot, groupNew: boolean) => {
    const cur = curOf(sl.slot);
    const locked = !!car.mods?.slots?.[sl.slot]?.locked && writes(car);
    const all = optionsOf(sl);
    const typed = all.some((o) => o.type);
    const wk = `${i}:${sl.slot}`;
    const type = typed ? (wt[wk] ?? '') : '';
    const types = typed ? WHEEL_TYPES.filter(([k]) => all.some((o) => o.type === k)) : [];
    const lacks = (o: Opt) => sl.model3d !== false && !!gv && !!g3 && !g3.hasModel(gv, o.p);
    const mostLack = !!gv && !!g3 && all.length > 8 && all.filter(lacks).length * 2 > all.length;
    const shown = type ? all.filter((o) => o.type === type || o.p === cur || sl.stock.includes(o.p)) : all;
    const label = (o: Opt) =>
      `${o.name ?? `Option ${o.i + 1}`}${sl.stock.includes(o.p) ? ' · Stock' : ''}${!mostLack && lacks(o) ? (writes(car) ? ' · No 3D model yet: it will still be fitted' : ' · No 3D model yet') : ''}`;
    const id = `ms-${i}-${sl.slot}`;
    const changed = has(sl.slot);
    return (
      <div key={sl.slot} className={cn('flex flex-col gap-1.5 rounded-xl border px-3 py-2.5', changed ? 'border-primary/50 bg-select-soft' : 'border-line bg-tint/[0.02]')}>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={id} className="text-[13.5px] font-medium">
            {sl.label}
          </label>
          {sl.new && !groupNew && <ExperimentalTag label="New, not tested on a PS5" />}
          {changed && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-medium text-primary">{writes(car) ? 'Will be changed' : 'Tried on'}</span>}
          {locked && (
            <Explain why="The game keeps this slot locked on this car, so it is left as it is.">
              <span className="inline-flex items-center gap-1 text-[11.5px] text-muted-foreground">
                <Lock className="size-3" /> Locked
              </span>
            </Explain>
          )}
        </div>
        {types.length > 1 && (
          <label className="flex items-center gap-2 text-[12px] text-muted-foreground">
            Wheel type
            <select value={type} onChange={(e) => setWt((w) => ({ ...w, [wk]: e.target.value }))} className="min-w-0 flex-1 rounded-md border border-line bg-surface px-1.5 py-1 text-[12.5px] text-foreground">
              <option value="">All wheel types</option>
              {types.map(([k, n]) => (
                <option key={k} value={k}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )}
        <select
          id={id}
          value={cur ?? ''}
          disabled={locked}
          onChange={(e) => pick(sl, e.target.value || null)}
          className="w-full rounded-lg border border-line bg-surface px-2 py-1.5 text-[13px] text-foreground disabled:opacity-50"
        >
          {(sl.nullable !== false || forced) && <option value="">{sl.nullable === false ? 'Stock (forced: this model has no stock part here)' : 'Stock'}</option>}
          {typed && !type
            ? [
                ...shown.filter((o) => !o.type).map((o) => <option key={o.p} value={o.p}>{label(o)}</option>),
                ...types.map(([k, n]) => (
                  <optgroup key={k} label={n}>
                    {shown.filter((o) => o.type === k).map((o) => <option key={o.p} value={o.p}>{label(o)}</option>)}
                  </optgroup>
                )),
              ]
            : shown.map((o) => <option key={o.p} value={o.p}>{label(o)}</option>)}
          {cur != null && !sl.options.includes(cur) && <option value={cur}>{partName(sl, cur)}</option>}
        </select>
        {swapped[sl.slot] && !changed && <p className="text-[12px] font-medium text-primary">A part from another car goes here (Parts from other cars, below).</p>}
        {mostLack && (
          <p className="text-[11.5px] leading-snug text-muted-foreground">
            Most of these have no 3D model yet, so the car is shown without them.{writes(car) ? ' They are still fitted when you save.' : ''}
          </p>
        )}
        {changed && (
          <p className="flex flex-wrap items-center gap-1.5 text-[12px] text-muted-foreground">
            <span>{partName(sl, nowOf(sl.slot))}</span>
            <ArrowRight className="size-3.5" aria-label="becomes" />
            <span className="font-medium text-foreground">{partName(sl, cur)}</span>
          </p>
        )}
      </div>
    );
  };

  const livery = (slots ?? []).filter((s) => s.slot === 'livery');
  const parts = (slots ?? []).filter((s) => s.slot !== 'livery');
  const groupOfSlot = (s: ModSlot) => GROUPS.findIndex(([, l]) => l.includes(s.slot));
  const groups: [string, ModSlot[], LucideIcon][] = [...GROUPS.map(([n, , ic], k) => [n, parts.filter((s) => groupOfSlot(s) === k), ic] as [string, ModSlot[], LucideIcon]), ['Other parts', parts.filter((s) => groupOfSlot(s) < 0), Wrench]];

  return (
    <Section
      title="3D editor: mods and livery"
      note="Look at any of your cars in 3D, try parts on, and pick one part per slot from the game’s own parts for that model."
      action={<ExperimentalTag label="Experimental, not tested on a PS5" />}
    >
      <p className="rounded-xl bg-warn-soft px-4 py-3 text-[13.5px] leading-relaxed text-warn">{EXP}</p>
      {safe && (
        <p className="rounded-xl border border-line bg-tint/[0.03] px-4 py-3 text-[13.5px] leading-relaxed">
          Mods and liveries aren’t written while Experimental is off. Turn on Experimental at the top to write them. You can try them on in 3D without it.
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <h4 className="text-[13px] font-medium text-muted-foreground">Your cars</h4>
        <ul className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-2" aria-label="Your cars">
          {list.map((c, k) => {
            const n = Object.keys(picksOf(c, k)).length;
            return (
              <li key={`${c.key ?? c.model}${k}`} className="w-44 shrink-0 snap-start">
                <button
                  type="button"
                  aria-pressed={k === i}
                  onClick={() => {
                    setSel(k);
                    setMissing([]);
                  }}
                  title={`${c.label} · ${whereText(c)}`}
                  className={cn(
                    'flex w-full flex-col gap-1.5 rounded-xl border p-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring',
                    k === i ? 'border-primary/60 bg-select-soft' : 'border-line bg-tint/[0.03] hover:border-line-strong',
                  )}
                >
                  {thumb(c)}
                  <span className="flex flex-col px-1 pb-0.5">
                    <span className="truncate text-[13px] font-medium">{c.label}</span>
                    <span className="truncate text-[11.5px] text-muted-foreground">{whereText(c)}</span>
                    {n > 0 && <span className="text-[11.5px] font-medium text-primary">{writes(c) ? `${n} change${n === 1 ? '' : 's'}` : `${n} tried on`}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="@container">
        <div className="grid gap-4 @4xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] @4xl:items-start">
          <div className="flex flex-col gap-2 @4xl:sticky @4xl:top-2">
            {show3d ? (
              <Car3D
                model={car.model}
                label={car.label}
                words={car.mods?.words}
                mods={view}
                cfg={cfg[i] ?? null}
                onCfg={(c) => setCfg((x) => ({ ...x, [i]: c }))}
                onMissing={setMissing}
              />
            ) : (
              <div className="grid aspect-[16/10] w-full place-items-center rounded-2xl border border-line bg-[radial-gradient(120%_90%_at_50%_15%,#3b3f4d_0%,#16181f_72%)] p-6 text-center">
                <div className="flex flex-col items-center gap-3">
                  <Box className="size-8 text-white/70" strokeWidth={1.5} />
                  <Button
                    onClick={() => {
                      opened = true;
                      setShow3d(true);
                    }}
                  >
                    Load the 3D view
                  </Button>
                  <p className="max-w-[44ch] text-[12px] leading-relaxed text-white/70">
                    Downloads Save Garage’s 3D models list (about 24 MB) and then each car, a few MB each, from savegarage.dev.
                  </p>
                </div>
              </div>
            )}
            {pickedMissing.length > 0 && (
              <p className="text-[12px] leading-snug text-muted-foreground">
                Some parts picked have no 3D model yet, so the car is shown without them.{writes(car) ? ' They will still be fitted when you save.' : ''}
              </p>
            )}
          </div>

          <div className="@container flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-[15px] font-medium">Mods and livery · {car.label}</h4>
              {nPicked > 0 && (
                <Button variant="secondary" size="sm" onClick={undo}>
                  <Undo2 className="size-4" />
                  Undo changes to this car
                </Button>
              )}
            </div>
            {why && (
              <p className="rounded-xl border border-line bg-tint/[0.03] px-3 py-2.5 text-[13px] leading-relaxed">
                {why}
                {car.modWhy !== 'no_slots' && ' You can still try parts on it in 3D here, but they won’t be written.'}
              </p>
            )}
            {!why && safe && <p className="text-[12.5px] text-muted-foreground">Tried on in 3D only: turn on Experimental to write these into the save.</p>}
            {!!slots?.length && <p className="text-[12.5px] text-muted-foreground">One part per slot, from the game’s own parts for this model.</p>}
            {!slots ? (
              <p className="text-[13px] text-muted-foreground">Looking up this car’s mod slots…</p>
            ) : !slots.length ? (
              car.modWhy !== 'no_slots' && <p className="text-[13px] text-muted-foreground">The game has no mod slots for this model.</p>
            ) : (
              <>
                {livery.length > 0 && (
                  <section className="flex flex-col gap-2">
                    <h5 className="flex items-center gap-1.5 text-[13.5px] font-semibold">
                      <Sparkles className="size-4 text-muted-foreground" /> Livery
                    </h5>
                    {livery.map((s) => slotRow(s, false))}
                  </section>
                )}
                {parts.length > 0 && <h5 className="mt-1 text-[13.5px] font-semibold">Parts</h5>}
                {writes(car) && (
                  <section className="flex flex-col gap-1.5 rounded-xl border border-bad/40 bg-bad/5 px-3 py-2.5">
                    <label className="flex items-start gap-2 text-[13px]">
                      <input type="checkbox" checked={forced} onChange={(e) => setForce(e.target.checked)} className="mt-0.5 size-4 accent-[var(--color-primary)]" />
                      <span>
                        <b className="font-medium">Force any part</b> <span className="text-muted-foreground">(experimental)</span>: write the parts picked for this car even where the
                        game lists no slot or option for them on this model, such as Stock on a slot every version of it fills.
                      </span>
                    </label>
                    {forced && (
                      <p className="text-[12px] leading-relaxed text-bad">
                        The game can crash, put the car back as it was, or just not show the part. Play offline when you try it, and keep a backup of the save. Trackers are never
                        written, forced or not.
                      </p>
                    )}
                  </section>
                )}
                {groups.map(([name, l, Icon]) => {
                  if (!l.length) return null;
                  const allNew = l.every((s) => s.new);
                  return (
                    <section key={name} className="flex flex-col gap-2">
                      <h6 className="flex flex-wrap items-center gap-1.5 text-[13px] font-medium text-muted-foreground">
                        <Icon className="size-4" /> {name}
                        {allNew && <ExperimentalTag label="New, not tested on a PS5" />}
                      </h6>
                      {allNew && catalogue?.newNote && <p className="text-[11.5px] leading-snug text-muted-foreground">{catalogue.newNote}</p>}
                      <div className="grid gap-2 @lg:grid-cols-2">{l.map((s) => slotRow(s, allNew))}</div>
                    </section>
                  );
                })}
                {car.model && car.modEdit && (writes(car) ? (
                  <PartSwap model={car.model} label={car.label} picked={swapped} onPick={swapPick} />
                ) : (
                  <p className="text-[12.5px] text-muted-foreground">Parts from other cars: turn on Experimental at the top to fit a part of another model on this car.</p>
                ))}
              </>
            )}
          </div>
        </div>
      </div>
    </Section>
  );
}
