import { Box, Check, Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Car3D } from '../../components/Car3D';
import { Button } from '../../components/ui';
import { vehiclePic, type ArtMap } from '../../lib/art';
import { cn } from '../../lib/cn';
import type { Draft } from '../../lib/draft';
import { Chips, ExperimentalTag, Explain, SearchBox, Section } from './common';

/** One entry of GET /api/garage `standouts` (engine garage.py STANDOUT VEHICLES, GAME CONFIGURATION LOOKS, GAME VARIANTS). */
export type Standout = {
  model: string;
  preset: string;
  name: string;
  image: string | null;
  look: boolean;
  game?: boolean;
  called?: boolean;
  mission?: string | null;
  config: number | null;
  note?: string | null;
  oversized?: boolean;
  dropped?: number;
};
export type Spot = { id: string; property: string; label: string; garage: string; ambient: boolean; index: number; free: boolean; experimental: boolean };
type Prop = { id: string; kind: string; owned: boolean };
type Model = { model: string; name: string; label: string; class: string };

type Kind = 'standout' | 'look' | 'game' | 'mission';
const KIND_OF = (v: Standout): Kind | null => (v.called ? null : v.look ? 'look' : v.game ? 'game' : v.mission ? 'mission' : 'standout');
const KINDS: { value: Kind; label: string; note: string }[] = [
  {
    value: 'standout',
    label: 'Standout vehicles',
    note: 'The game’s standout looks of ordinary cars (pull request #92 by DKSus17). Each one is a recipe the engine checks before writing, added with its own parts and without a tracker.',
  },
  {
    value: 'look',
    label: 'Game configuration looks',
    note: 'The game’s own versions of a car with parts the Mod shop can’t fit, such as the wide fenders of the ’88 Comet. Not tested on a PS5 yet.',
  },
  {
    value: 'game',
    label: 'More from the game’s data',
    note: 'The game’s other standout cars, each with the part list the game builds it with (research by someasshole). Not tested on a PS5 yet.',
  },
  {
    value: 'mission',
    label: 'Mission versions',
    note: 'Cars the game builds for its missions, added as a look of their ordinary car. Parts only the mission version’s own model has are left out, so some may look a little different. Not tested on a PS5 yet.',
  },
];
const OVERSIZED = 'Owners report this one clips through the garage and explodes when its garage door is opened. Call it with ScooterBrothers instead of fetching it from the garage.';
const sortName = (s: string) => s.replace(/^\W+/, '');
/** The standout photos this app ships in public/art/standouts (Save Garage's ui/art/standouts, "<model>-<preset>.webp").
 *  The engine names a photo only when its own ui/art has it, which this app's engine build leaves out. */
const PHOTOS = new Set('0bba2261-0f7cea84 0d4e5f4d-7d48eaee 0d4e5f4d-e7ef6335 1004eda4-6d630011 1044926f-6a3806d9 14d69010-c08cd01e 1635c007-1c1470af 17420102-1ce31f57 196f9418-084b316a 196f9418-883da9e1 25676eaf-1bd38367 258c9364-993e3cb6 2b7f9de3-0302bd72 2d6d913b-ee805833 2ef89e46-cd340ca1 3944d5a0-236436bf 39da2754-701f3482 3d29cd2b-0cddb44c 3dee5eda-7bc324cb 3e3d1f59-9f91b4b6 4543b74d-b2761afa 462fe277-25520c8f 462fe277-bea54383 4dc079d7-2d44696c 4e4efe36-c3a10d19 4ee74355-a5871f08 4ee74355-c40c688d 5255a737-57a00fa1 59e0fbf3-06ec0aec 615872f5-69ac6a85 63171d46-9703cc21 68a5d1ef-01cbdef4 7324e3d9-1868974c 734c5e50-d6b5257b 78529595-2427c93d 81634188-e9eca56f 81e38f7f-2e8939ab 81e38f7f-b0a71748 831a21d5-dcad3f31 8cf5cae1-eb876476 a5325278-2ca6bdbb a9cd7aa5-0e3292e8 ba5334ac-842a9a8f bb78956a-dcfa746e cc891feb-e39dd5a4 cff986eb-6b2e1a88 d3be5f0c-9cf77514 d757d97d-56b9d012 de05fb87-d4cb11ea f3a5f200-1220ebb7 f8c2e0e7-0d86c547 f8c2e0e7-9a7e96f5 fa9d4065-f0a6d024'.split(' '));
const photoOf = (v: Standout) => v.image ?? (PHOTOS.has(`${v.model}-${v.preset}`) ? `${v.model}-${v.preset}.webp` : null);

/**
 * Standout vehicles (Save Garage 1.56.0's Garage › Standout vehicles, ported): the game's standout looks, configuration
 * looks, standouts from the game's data and mission versions, each added whole with `"standout": "<preset>"` into an
 * indoor spot of a standard garage the save already owns (the engine refuses any other spot with bad_spot). Always
 * experimental. The aircraft standouts (called with ScooterBrothers) aren't offered here.
 */
export function Standouts({
  list,
  spots,
  properties,
  catalogue,
  draft,
  setDraft,
  safe,
  art,
  room,
}: {
  list: Standout[];
  spots: Spot[];
  properties: Prop[];
  catalogue: Model[];
  draft: Draft;
  setDraft: (f: (d: Draft) => Draft) => void;
  safe: boolean;
  art: ArtMap | null;
  /** vehicles the phone can still list after the other picks */
  room: number;
}) {
  const [kind, setKind] = useState<Kind>('standout');
  const [find, setFind] = useState('');
  const [spotPick, setSpotPick] = useState('');
  const [view, setView] = useState<string | null>(null);
  const [cfg, setCfg] = useState<string | null>(null);
  const byModel = useMemo(() => new Map(catalogue.map((m) => [m.model, m])), [catalogue]);
  const picks = draft.garageStandouts ?? [];

  const owned = new Set(properties.filter((p) => p.owned && p.kind === 'garage').map((p) => p.id));
  const used = new Set([...picks.map((p) => p.spot), ...(draft.garageShared ?? []).flatMap((x) => (x.spot ? [x.spot] : []))]);
  const open = spots.filter((s) => s.free && !s.ambient && owned.has(s.property) && !used.has(s.id));
  const spot = open.find((s) => s.id === spotPick) ?? open[0];
  const spotText = (s: Spot) => `${s.label} · Spot ${s.index + 1}`;

  const words = find.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const all = list.filter((v) => KIND_OF(v) !== null);
  const counts = Object.fromEntries(KINDS.map((k) => [k.value, all.filter((v) => KIND_OF(v) === k.value).length])) as Record<Kind, number>;
  const shown = all
    .filter((v) => KIND_OF(v) === kind)
    .filter((v) => {
      const m = byModel.get(v.model);
      const text = `${v.name} ${m?.label ?? ''} ${m?.name ?? ''} ${m?.class ?? ''}`.toLowerCase();
      return words.every((w) => text.includes(w));
    })
    .sort((a, b) => sortName(a.name).localeCompare(sortName(b.name)));
  const viewing = view ? all.find((v) => v.model + ':' + v.preset === view) : undefined;

  const can = !safe && !!spot && room > 0;
  const why = safe
    ? 'Standout vehicles are experimental: turn on Experimental features at the top to add one.'
    : room <= 0
      ? 'The phone lists 40 vehicles at most, and your picks reach that. Untick a car first.'
      : !spot
        ? 'No free spot inside a standard garage you already own. A standout goes only there, not in a safehouse, an edition garage, parking, or a garage given in this edit. Remove a car in the game, save, and copy your saves again.'
        : undefined;

  const add = (v: Standout) => {
    if (!can || !spot) return;
    const m = byModel.get(v.model);
    setDraft((d) => ({
      ...d,
      garageStandouts: [...(d.garageStandouts ?? []), { model: v.model, preset: v.preset, spot: spot.id, label: v.name, spotLabel: spotText(spot), base: m?.label ?? v.model }],
    }));
    setSpotPick('');
  };
  const drop = (spotId: string) => setDraft((d) => ({ ...d, garageStandouts: (d.garageStandouts ?? []).filter((p) => p.spot !== spotId) }));

  return (
    <Section
      title="Standout vehicles"
      note="Whole cars as the game builds them: standout looks, configuration looks and mission versions. Each one goes into a free spot inside a standard garage you already own."
      action={<SearchBox value={find} onChange={setFind} placeholder="Search standouts" />}
    >
      <div className="flex flex-wrap items-center gap-2">
        <ExperimentalTag />
        <span className="text-[13px] text-muted-foreground">
          A PS5 loaded all 55 standout looks from an earlier version of this writer (DKSus17, 4 Dec 2026). The form written now isn’t tested on a PS5 yet. Keep a backup of the save.
        </span>
      </div>
      {safe && <p className="rounded-xl bg-warn-soft px-4 py-3 text-[14px] leading-relaxed text-warn">Turn on Experimental features at the top to add a standout. You can still look through them and view them in 3D.</p>}

      {!safe && (
        <div className="flex flex-wrap items-center gap-3">
          {open.length ? (
            <label className="flex items-center gap-2 text-[13px] text-muted-foreground">
              Goes into
              <select
                value={spot?.id ?? ''}
                onChange={(e) => setSpotPick(e.target.value)}
                className="rounded-lg border border-line bg-tint/[0.04] px-2 py-1 text-[13px] text-foreground"
              >
                {open.map((s) => (
                  <option key={s.id} value={s.id}>
                    {spotText(s)}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className="rounded-xl bg-warn-soft px-4 py-3 text-[14px] leading-relaxed text-warn">{why}</p>
          )}
        </div>
      )}

      {picks.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {picks.map((p) => (
            <li key={p.spot} className="flex flex-wrap items-center gap-2 rounded-xl bg-select-soft px-3 py-2 text-[13.5px]">
              <Check className="size-4 text-primary" strokeWidth={2.5} aria-hidden="true" />
              <span className="font-medium">{p.label}</span>
              <span className="text-muted-foreground">→ {p.spotLabel}</span>
              <button type="button" onClick={() => drop(p.spot)} className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[12px] text-muted-foreground hover:text-foreground">
                <X className="size-3.5" aria-hidden="true" />
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      <Chips label="Kind" value={kind} onChange={(k) => setKind(k)} options={KINDS.filter((k) => counts[k.value]).map((k) => ({ value: k.value, label: k.label, count: counts[k.value] }))} />
      <p className="text-[13px] leading-relaxed text-muted-foreground">{KINDS.find((k) => k.value === kind)?.note}</p>

      {viewing && (
        <div className="flex flex-col gap-2 rounded-2xl border border-line bg-tint/[0.03] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-heading text-[15px] font-semibold">{viewing.name}</span>
            <Button variant="secondary" size="sm" onClick={() => setView(null)}>
              Close 3D
            </Button>
          </div>
          <Car3D
            model={viewing.mission ?? viewing.model}
            label={viewing.name}
            mods={{}}
            cfg={cfg ?? (viewing.config != null ? String(viewing.config) : null)}
            onCfg={setCfg}
            className="h-[360px]"
          />
          {viewing.config == null && <p className="text-[12.5px] text-muted-foreground">The 3D view shows the base model; the standout’s own parts aren’t drawn.</p>}
        </div>
      )}

      <p className="text-[12.5px] text-muted-foreground">{shown.length === 1 ? '1 vehicle' : `${shown.length} vehicles`}</p>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((v) => {
          const id = v.model + ':' + v.preset;
          const m = byModel.get(v.model);
          const n = picks.filter((p) => p.model + ':' + p.preset === id).length;
          const photo = kind === 'standout' && photoOf(v) ? `art/standouts/${photoOf(v)}` : m ? vehiclePic(art, m.name, m.model, m.label) : null;
          const note = v.oversized ? OVERSIZED : v.mission && v.dropped ? (v.dropped === 1 ? 'One of its parts is left out: only the mission version’s own model has it.' : `${v.dropped} of its parts are left out: only the mission version’s own model has them.`) : kind === 'standout' ? v.note : null;
          return (
            <li key={id} className={cn('flex flex-col gap-2 rounded-2xl border p-3', n ? 'border-primary/60 bg-select-soft' : 'border-line bg-tint/[0.03]')}>
              <div className="relative grid aspect-[16/9] w-full place-items-center overflow-hidden rounded-xl bg-[radial-gradient(ellipse_at_center,rgb(255_255_255/0.08),transparent_70%)]">
                {photo ? <img src={photo} alt="" loading="lazy" decoding="async" className="size-full object-cover" /> : <span className="text-[12px] text-muted-foreground">No picture yet</span>}
                {n > 0 && <span className="absolute top-2 left-2 rounded-full bg-primary px-2 py-0.5 text-[11.5px] font-medium text-primary-foreground">{n} picked</span>}
              </div>
              <span className="font-heading text-[14.5px] font-semibold leading-snug">{v.name}</span>
              <span className="text-[12.5px] text-muted-foreground">
                Base model: {m?.label ?? v.model}
                {m?.class ? ` · ${m.class}` : ''}
              </span>
              <span className="flex flex-wrap gap-1.5">
                <ExperimentalTag />
                {kind === 'standout' && !photoOf(v) && <ExperimentalTag label="No photo yet" />}
                {kind !== 'standout' && <ExperimentalTag label="Not tested on a PS5" />}
              </span>
              {note && <p className="rounded-lg bg-warn-soft px-3 py-2 text-[12.5px] leading-relaxed text-warn">{note}</p>}
              <span className="mt-auto flex flex-wrap items-center gap-2 pt-1">
                <Button
                  variant="secondary"
                  size="sm"
                  aria-pressed={view === id}
                  onClick={() => {
                    setView(view === id ? null : id);
                    setCfg(null);
                  }}
                >
                  <Box className="size-4" aria-hidden="true" />
                  View in 3D
                </Button>
                <Explain why={can ? undefined : why}>
                  <Button size="sm" disabled={!can} onClick={() => add(v)} aria-label={`Add: ${v.name}`}>
                    <Plus className="size-4" aria-hidden="true" />
                    Add
                  </Button>
                </Explain>
              </span>
            </li>
          );
        })}
      </ul>
      {shown.length === 0 && <p className="text-[13px] text-muted-foreground">No vehicles match. Clear the search.</p>}
    </Section>
  );
}
