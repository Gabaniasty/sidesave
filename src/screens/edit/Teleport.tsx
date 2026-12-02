import { MapPin, Navigation } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, Tag } from '../../components/ui';
import { cn } from '../../lib/cn';
import { rawKey, withRaw, type RawEdit } from '../../lib/draft';
import { useEngine } from '../../lib/engine';
import { POSITION, readPosition, type Position } from '../../lib/savedata';
import { isAutosave, missionName, slotTitle, type Slot } from '../../lib/sg';
import { Explain, Loading, Section, Unavailable, Why, type TabProps } from './common';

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
        title="Jump to a place from your other saves"
        note="Each of your saves remembers exactly where you stood, so these are real spots in the game, on solid ground."
      >
        {others.length === 0 ? (
          <Why>
            None of your other saves has a position the editor can read, so there are no places to pick here. Save in a few spots in the game, copy your
            saves again, and they’ll show up. You can still type coordinates below.
          </Why>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {others.map(({ slot: s, pos }) => {
              const on = target && Math.abs(target.x - pos.x) < 0.01 && Math.abs(target.y - pos.y) < 0.01;
              const same = Math.abs(here.x - pos.x) < 1 && Math.abs(here.y - pos.y) < 1;
              return (
                <li key={s.file}>
                  <Explain why={same ? 'This save already puts you right here, so jumping there changes nothing. Pick another place.' : undefined}>
                  <button
                    type="button"
                    disabled={same}
                    onClick={() => go(pos, `where ${slotTitle(s)} was saved`)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50',
                      on ? 'border-primary/60 bg-select-soft' : 'border-line bg-white/[0.03] hover:border-line-strong',
                    )}
                  >
                    <MapPin className={cn('size-5 shrink-0', on ? 'text-primary' : 'text-muted-foreground')} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[14.5px] font-medium">{missionName(s)}</span>
                      <span className="tabular text-[12.5px] text-muted-foreground">
                        {isAutosave(s) ? 'Autosave' : slotTitle(s)} · {fmt(pos.x)}, {fmt(pos.y)}, {fmt(pos.z)}
                      </span>
                    </span>
                    {same ? <Tag>Same spot</Tag> : on ? <Tag tone="select">Chosen</Tag> : null}
                  </button>
                  </Explain>
                </li>
              );
            })}
          </ul>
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
        Experimental: the game reads this position when the save loads. A clickable Leonida map is planned once a properly
        licensed map is available.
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
