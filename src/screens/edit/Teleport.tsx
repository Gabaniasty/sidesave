import { Navigation, Star, Trash2 } from 'lucide-react';
import { loadSpots, mergeSpots, saveSpots, type Spot } from '../../lib/spots';
import { useEffect, useState } from 'react';
import { Button, Tag } from '../../components/ui';
import { cn } from '../../lib/cn';
import { rawKey, withRaw, type RawEdit } from '../../lib/draft';
import { useEngine } from '../../lib/engine';
import { POSITION, readPosition, type Position } from '../../lib/savedata';
import { missionName, slotTitle, type Slot } from '../../lib/sg';
import { Explain, Loading, SearchBox, Section, Unavailable, Why, type TabProps } from './common';
import { SpotMap } from './SpotMap';

const AXES = ['x', 'y', 'z'] as const;
const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/**
 * Teleport: where you appear when the save loads. The save keeps your character's position in PlayerPed › Position
 * (x, y, z, in game metres). Each of your other saves remembers where you stood, so those are safe, real places to
 * jump to; exact coordinates can be typed too.
 */
export function Teleport({ slot, draft, setDraft }: TabProps) {
  const { state } = useEngine();
  const [here, setHere] = useState<Position | null | undefined>(undefined);
  const [others, setOthers] = useState<{ slot: Slot; pos: Position }[]>([]);
  const [typed, setTyped] = useState({ x: '', y: '', z: '' });
  const [spots, setSpots] = useState<Spot[]>(loadSpots);
  const [find, setFind] = useState('');
  const update = (next: Spot[]) => {
    setSpots(next);
    saveSpots(next);
  };
  const shownSpots = spots
    .filter((s) => !find || s.name.toLowerCase().includes(find.toLowerCase()))
    .sort((a, b) => Number(!!b.fav) - Number(!!a.fav) || a.name.localeCompare(b.name));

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

  // Every position read is a real place: keep it in the player's spot library, named after the mission it was saved in.
  useEffect(() => {
    if (!here) return;
    const found = [{ name: missionName(slot) || slotTitle(slot), ...here }, ...others.map((o) => ({ name: missionName(o.slot) || slotTitle(o.slot), ...o.pos }))];
    setSpots((cur) => {
      const next = mergeSpots(cur, found.map(({ name, x, y, z }) => ({ name, x, y, z })));
      if (next !== cur) saveSpots(next);
      return next;
    });
  }, [here, others, slot]);

  if (here === undefined) return <Loading />;
  if (!here)
    return (
      <Unavailable why="This save doesn’t keep a position the editor can read, so teleporting isn’t offered for it. Save somewhere else in the game, copy your saves again, and try once more." />
    );

  const picked = AXES.map((a) => draft.raw?.[rawKey(POSITION.section, [...POSITION.path, '$' + a])]);
  const target = picked.some(Boolean) ? { x: Number(picked[0]?.newValue ?? here.x), y: Number(picked[1]?.newValue ?? here.y), z: Number(picked[2]?.newValue ?? here.z) } : null;

  const go = (p: { x: number; y: number; z: number }, label: string) =>
    setDraft((d) =>
      withRaw(
        d,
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
  const reset = () => go(here, 'back to where you saved');

  const valid = AXES.every((a) => typed[a].trim() !== '' && Number.isFinite(Number(typed[a])) && Math.abs(Number(typed[a])) < 20000);

  return (
    <div className="flex flex-col gap-10">
      <Section title="Where you'll appear" note="The position stored in this save. Loading it puts you here.">
        <div className="grid gap-3 sm:grid-cols-2">
          <PosCard title="Now" pos={here} />
          <PosCard title={target ? 'After your change' : 'No change yet'} pos={target} highlight={!!target} onClear={target ? reset : undefined} />
        </div>
      </Section>

      <Section
        title="Your Leonida spots"
        note={`Every place one of your saves was made is kept here, ${spots.length} so far. They’re real spots in the game, on solid ground, so they’re the safe places to teleport to. Save somewhere new in the game and copy your saves again, and that place is added too. Click a dot on the map or a spot in the list.`}
      >
        {spots.length < 2 ? (
          <Why>
            Only this save’s own position is known so far. Save in a few different places in the game (a safehouse, a beach, the airport), copy your saves
            again, and each place shows up here and stays, even after those saves are overwritten. You can still type coordinates below.
          </Why>
        ) : (
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            <SpotMap spots={shownSpots} here={here} target={target} onPick={(s) => go(s, s.name)} />
            <div className="flex min-w-0 flex-col gap-3">
              <SearchBox value={find} onChange={setFind} placeholder="Search your spots" />
              <ul className="flex max-h-[420px] flex-col gap-2 overflow-y-auto pr-1">
                {shownSpots.map((s) => {
                  const on = !!target && Math.abs(target.x - s.x) < 0.01 && Math.abs(target.y - s.y) < 0.01;
                  const same = Math.abs(here.x - s.x) < 3 && Math.abs(here.y - s.y) < 3;
                  return (
                    <li
                      key={s.id}
                      className={cn('flex items-center gap-2 rounded-xl border px-3 py-2', on ? 'border-primary/60 bg-select-soft' : 'border-line bg-white/[0.03]')}
                    >
                      <button
                        type="button"
                        aria-label={s.fav ? 'Remove from favourites' : 'Add to favourites'}
                        aria-pressed={!!s.fav}
                        onClick={() => update(spots.map((x) => (x.id === s.id ? { ...x, fav: !x.fav } : x)))}
                        className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-white/[0.06]"
                      >
                        <Star className={cn('size-4', s.fav ? 'fill-primary text-primary' : 'text-muted-foreground')} />
                      </button>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <input
                          aria-label="Spot name"
                          value={s.name}
                          onChange={(e) => update(spots.map((x) => (x.id === s.id ? { ...x, name: e.target.value.slice(0, 60) } : x)))}
                          className="w-full truncate bg-transparent text-[14px] font-medium outline-none focus:underline"
                        />
                        <span className="tabular text-[12px] text-muted-foreground">
                          {fmt(s.x)}, {fmt(s.y)}, {fmt(s.z)}
                        </span>
                      </span>
                      {same ? (
                        <Tag>You’re here</Tag>
                      ) : on ? (
                        <Tag tone="select">Chosen</Tag>
                      ) : (
                        <Button size="sm" variant="secondary" onClick={() => go(s, s.name)}>
                          <Navigation className="size-3.5" />
                          Go
                        </Button>
                      )}
                      <button
                        type="button"
                        aria-label={`Delete ${s.name}`}
                        onClick={() => update(spots.filter((x) => x.id !== s.id))}
                        className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-white/[0.06] hover:text-foreground"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </li>
                  );
                })}
                {shownSpots.length === 0 && <li className="text-[13px] text-muted-foreground">No spot matches that search.</li>}
              </ul>
            </div>
          </div>
        )}
      </Section>

      <Section
        title="Exact coordinates"
        note="For when you know them. X and Y are east and north in metres; Z is height. Too low puts you under the ground, so use a known spot's height."
      >
        <div className="flex flex-wrap items-end gap-3">
          {AXES.map((a) => (
            <label key={a} className="flex flex-col gap-1.5 text-[12.5px] text-muted-foreground">
              {a.toUpperCase()}
              <input
                inputMode="decimal"
                value={typed[a]}
                placeholder={fmt(here[a])}
                onChange={(e) => setTyped((t) => ({ ...t, [a]: e.target.value.replace(/[^0-9.\-]/g, '') }))}
                className="tabular h-11 w-36 rounded-[10px] border border-line bg-white/[0.03] px-3 font-mono text-[15px] text-foreground outline-none focus:border-ring"
              />
            </label>
          ))}
          <Explain
            why={
              valid
                ? undefined
                : 'Fill in all three boxes with numbers. Each must be between -20,000 and 20,000 metres; use a dot for decimals.'
            }
          >
          <Button
            variant="secondary"
            disabled={!valid}
            onClick={() => go({ x: Number(typed.x), y: Number(typed.y), z: Number(typed.z) }, 'typed coordinates')}
          >
            <Navigation className="size-4" />
            Teleport here
          </Button>
          </Explain>
        </div>
      </Section>

      <p className="text-[12.5px] leading-relaxed text-muted-foreground">
        Experimental: the game reads this position when the save loads. The map draws your own spots to scale (north is up); it has no game
        artwork behind it, because there is no freely licensed Leonida map. Your spots are kept on this computer only.
      </p>
    </div>
  );
}

function PosCard({ title, pos, highlight, onClear }: { title: string; pos: { x: number; y: number; z: number } | null; highlight?: boolean; onClear?: () => void }) {
  return (
    <div className={cn('flex flex-col gap-2 rounded-xl border p-4', highlight ? 'border-primary/50 bg-select-soft' : 'border-line bg-white/[0.03]')}>
      <span className="flex items-center justify-between text-[12.5px] text-muted-foreground">
        {title}
        {onClear && (
          <button type="button" onClick={onClear} className="rounded-md px-2 py-0.5 text-[12px] hover:bg-white/[0.08]">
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
