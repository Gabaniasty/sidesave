import { Building2, Home, Landmark, MapPin as MapPinIcon, Navigation, Star, Store, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button, Tag } from '../../components/ui';
import { cn } from '../../lib/cn';
import { rawKey, withRaw, type RawEdit } from '../../lib/draft';
import { useEngine, useLoad } from '../../lib/engine';
import { PRESETS, type PresetKind } from '../../lib/presets';
import { POSITION, readPosition, type Position } from '../../lib/savedata';
import { missionName, q, slotTitle, type Slot } from '../../lib/sg';
import { loadSpots, mergeSpots, saveSpots, type Spot } from '../../lib/spots';
import { Loading, SearchBox, Section, Unavailable, Why, type TabProps } from './common';
import { LeonidaMap, type MapPin } from './SpotMap';
import { withPick } from '../../lib/teleport';
import { TeleportMap, type TeleportRead } from './TeleportMap';

const AXES = ['x', 'y', 'z'] as const;
const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

type Filter = 'all' | 'mine' | PresetKind;
const FILTERS: { id: Filter; label: string; icon: typeof Store }[] = [
  { id: 'all', label: 'All', icon: MapPinIcon },
  { id: 'Store', label: 'Stores', icon: Store },
  { id: 'Bank', label: 'Banks', icon: Landmark },
  { id: 'House', label: 'Houses', icon: Home },
  { id: 'mine', label: 'Your spots', icon: Building2 },
];
type Place = { id: string; name: string; area: string; x: number; y: number; z: number; tone: MapPin['tone']; mine?: Spot };

/**
 * Teleport: where you appear when the save loads. The save keeps your character's position in PlayerPed › Position
 * (x, y, z, in game metres). You pick a place instead of typing numbers: the presets are real spots the game itself
 * wrote (lib/presets.ts), and every place one of your own saves was made is added as one of your spots. Each one is on
 * Rockstar's Leonida map exactly where it is in the game.
 */
export function Teleport({ slot, draft, setDraft }: TabProps) {
  const { state } = useEngine();
  // the engine's teleport (GET /api/world): the marker map, when the engine can read the save's load-in position
  const world = useLoad<{ teleport?: TeleportRead | null }>('/api/world' + q(slot.file));
  const tp = world.data?.teleport && !world.data.teleport.problem ? world.data.teleport : null;
  const [here, setHere] = useState<Position | null | undefined>(undefined);
  const [others, setOthers] = useState<{ slot: Slot; pos: Position }[]>([]);
  const [spots, setSpots] = useState<Spot[]>(loadSpots);
  const [find, setFind] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const update = (next: Spot[]) => {
    setSpots(next);
    saveSpots(next);
  };

  useEffect(() => {
    let live = true;
    void readPosition(slot.file).then((p) => live && setHere(p));
    const rest = (state?.slots ?? []).filter((s) => s.file !== slot.file);
    void Promise.all(rest.map(async (s) => ({ slot: s, pos: await readPosition(s.file) }))).then(
      (all) => live && setOthers(all.filter((o): o is { slot: Slot; pos: Position } => !!o.pos)),
    );
    return () => {
      live = false;
    };
  }, [slot.file, state?.slots]);

  // Every position read from one of your saves is a real place: keep it as one of your spots, named after its mission.
  useEffect(() => {
    if (!here) return;
    const found = [{ name: missionName(slot) || slotTitle(slot), ...here }, ...others.map((o) => ({ name: missionName(o.slot) || slotTitle(o.slot), ...o.pos }))];
    setSpots((cur) => {
      const next = mergeSpots(cur, found.map(({ name, x, y, z }) => ({ name, x, y, z })));
      if (next !== cur) saveSpots(next);
      return next;
    });
  }, [here, others, slot]);

  const places: Place[] = useMemo(
    () => [
      ...spots.map((s) => ({ id: 's' + s.id, name: s.name, area: 'Your spot', x: s.x, y: s.y, z: s.z, tone: 'mine' as const, mine: s })),
      ...PRESETS.map((p) => ({ ...p, tone: p.kind.toLowerCase() as MapPin['tone'] })),
    ],
    [spots],
  );
  const shown = places
    .filter((p) => filter === 'all' || (filter === 'mine' ? !!p.mine : p.id.startsWith('p') && PRESETS.find((q) => q.id === p.id)?.kind === filter))
    .filter((p) => !find || `${p.name} ${p.area}`.toLowerCase().includes(find.toLowerCase()))
    .sort((a, b) => Number(!!b.mine?.fav) - Number(!!a.mine?.fav) || Number(!!b.mine) - Number(!!a.mine) || a.name.localeCompare(b.name, undefined, { numeric: true }));

  if (here === undefined) return <Loading />;
  if (!here)
    return (
      <Unavailable why="This save doesn’t keep a position the editor can read, so teleporting isn’t offered for it. Save somewhere else in the game, copy your saves again, and try once more." />
    );

  const picked = AXES.map((a) => draft.raw?.[rawKey(POSITION.section, [...POSITION.path, '$' + a])]);
  const mapPick = draft.world.teleport ? draft.teleportPick : undefined;
  const target = mapPick
    ? { x: mapPick.x, y: mapPick.y, z: mapPick.z }
    : picked.some(Boolean)
      ? { x: Number(picked[0]?.newValue ?? here.x), y: Number(picked[1]?.newValue ?? here.y), z: Number(picked[2]?.newValue ?? here.z) }
      : null;
  const same = (a: { x: number; y: number }, b: { x: number; y: number } | null) => !!b && Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01;
  const targetPlace = target ? places.find((p) => same(p, target)) : undefined;
  const targetName = mapPick?.label ?? targetPlace?.name ?? draft.raw?.[rawKey(POSITION.section, [...POSITION.path, '$x'])]?.label?.split(' · ').slice(1).join(' · ') ?? 'Your pick';

  const go = (p: { x: number; y: number; z: number }, label: string) =>
    setDraft((d) =>
      withRaw(
        withPick(d, undefined),
        AXES.map(
          (a): RawEdit => ({
            section: POSITION.section,
            path: [...POSITION.path, '$' + a],
            value: here.raw[a],
            newValue: p[a],
            label: `Position ${a.toUpperCase()} · ${label}`,
            group: 'Teleport',
          }),
        ),
      ),
    );
  const pick = (p: Place) => go(p, p.name);
  const reset = () => (mapPick ? setDraft((d) => withPick(d, undefined)) : go(here, 'back to where you saved'));

  return (
    <div className="flex flex-col gap-10">
      <Section title="Where you'll appear" note="Loading this save puts you here. Pick a place on the map or in the list to change it.">
        <div className="grid gap-3 sm:grid-cols-2">
          <PosCard title="Now" pos={here} />
          <PosCard title={target ? `After your change: ${targetName}` : 'No change yet'} pos={target} highlight={!!target} onClear={target ? reset : undefined} />
        </div>
      </Section>

      {tp && <TeleportMap tp={tp} draft={draft} setDraft={setDraft} />}

      <Section
        title="Pick a place"
        note={`${PRESETS.length} places across Leonida, from banks and stores to houses, each exactly where the game puts it, plus ${spots.length} of your own spots: every place one of your saves was made.`}
      >
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <LeonidaMap
            pins={shown}
            here={here}
            target={target ? { ...target, name: targetName } : null}
            onPick={(id) => {
              const p = places.find((q) => q.id === id);
              if (p) pick(p);
            }}
          />
          <div className="flex min-w-0 flex-col gap-3">
            <SearchBox value={find} onChange={setFind} placeholder="Search a place or area, like Vice Beach" />
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Show">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="radio"
                  aria-checked={filter === f.id}
                  onClick={() => setFilter(f.id)}
                  className={cn(
                    'flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] transition-colors',
                    filter === f.id ? 'bg-primary text-primary-foreground' : 'bg-tint/[0.05] text-muted-foreground hover:text-foreground',
                  )}
                >
                  <f.icon className="size-3.5" />
                  {f.label}
                </button>
              ))}
            </div>
            <ul className="flex max-h-[min(62vh,640px)] flex-col gap-1.5 overflow-y-auto pr-1">
              {shown.map((p) => {
                const on = same(p, target);
                const atHere = Math.abs(here.x - p.x) < 3 && Math.abs(here.y - p.y) < 3;
                return (
                  <li key={p.id} className={cn('flex items-center gap-2 rounded-xl border px-3 py-2', on ? 'border-primary/60 bg-select-soft' : 'border-line bg-tint/[0.03]')}>
                    {p.mine ? (
                      <button
                        type="button"
                        aria-label={p.mine.fav ? 'Remove from favourites' : 'Add to favourites'}
                        aria-pressed={!!p.mine.fav}
                        onClick={() => update(spots.map((x) => (x.id === p.mine!.id ? { ...x, fav: !x.fav } : x)))}
                        className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-tint/[0.06]"
                      >
                        <Star className={cn('size-4', p.mine.fav ? 'fill-primary text-primary' : 'text-muted-foreground')} />
                      </button>
                    ) : (
                      <span className="grid size-8 shrink-0 place-items-center">
                        <span className={cn('size-2.5 rounded-full ring-1 ring-black/50', p.tone === 'bank' ? 'bg-[#f5c542]' : p.tone === 'house' ? 'bg-[#7ee0a8]' : 'bg-white')} />
                      </span>
                    )}
                    <span className="flex min-w-0 flex-1 flex-col">
                      {p.mine ? (
                        <input
                          aria-label="Spot name"
                          value={p.mine.name}
                          onChange={(e) => update(spots.map((x) => (x.id === p.mine!.id ? { ...x, name: e.target.value.slice(0, 60) } : x)))}
                          className="w-full truncate bg-transparent text-[14px] font-medium outline-none focus:underline"
                        />
                      ) : (
                        <span className="truncate text-[14px] font-medium">{p.name}</span>
                      )}
                      <span className="truncate text-[12px] text-muted-foreground">{p.mine ? 'Your spot, from one of your saves' : p.area}</span>
                    </span>
                    {atHere ? (
                      <Tag>You’re here</Tag>
                    ) : on ? (
                      <Tag tone="select">Chosen</Tag>
                    ) : (
                      <Button size="sm" variant="secondary" onClick={() => pick(p)}>
                        <Navigation className="size-3.5" />
                        Go
                      </Button>
                    )}
                    {p.mine && (
                      <button
                        type="button"
                        aria-label={`Delete ${p.mine.name}`}
                        onClick={() => update(spots.filter((x) => x.id !== p.mine!.id))}
                        className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-tint/[0.06] hover:text-foreground"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </li>
                );
              })}
              {shown.length === 0 && <li className="px-1 py-2 text-[13px] text-muted-foreground">No place matches that. Try an area name like Vice City, Port Gellhorn or Key Lento.</li>}
            </ul>
          </div>
        </div>
        <Why>
          Save somewhere new in the game and copy your saves again: that place is added to your spots and stays, even after the save is overwritten.
        </Why>
      </Section>

      <p className="text-[12.5px] leading-relaxed text-muted-foreground">
        Experimental: the game reads this position when the save loads. Every place is a spot the game itself wrote in a save, on the ground, so you land
        on your feet. The map is Rockstar’s official Leonida map. Your spots are kept on this computer only.
      </p>
    </div>
  );
}

function PosCard({ title, pos, highlight, onClear }: { title: string; pos: { x: number; y: number; z: number } | null; highlight?: boolean; onClear?: () => void }) {
  return (
    <div className={cn('flex flex-col gap-2 rounded-xl border p-4', highlight ? 'border-primary/50 bg-select-soft' : 'border-line bg-tint/[0.03]')}>
      <span className="flex items-center justify-between text-[12.5px] text-muted-foreground">
        {title}
        {onClear && (
          <button type="button" onClick={onClear} className="rounded-md px-2 py-0.5 text-[12px] hover:bg-tint/[0.08]">
            Undo
          </button>
        )}
      </span>
      {pos ? (
        <span className="tabular flex gap-4 font-mono text-[15px]">
          {AXES.map((a) => (
            <span key={a}>
              <span className="text-muted-foreground">{a.toUpperCase()} </span>
              {fmt(pos[a])}
            </span>
          ))}
        </span>
      ) : (
        <span className="text-[14px] text-muted-foreground">Pick a place below.</span>
      )}
    </div>
  );
}
