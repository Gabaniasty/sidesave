import { useState } from 'react';
import { Button } from '../../components/ui';
import { cn } from '../../lib/cn';
import { GROWTH_NAME, levelName, whoName, type CharEdit, type GrowthKey, type LevelKey, type Who, type WorldEdit } from '../../lib/draft';
import { useLoad } from '../../lib/engine';
import { q } from '../../lib/sg';
import { Loading, PickRow, Section, Unavailable, WhoSwitch, Why, type TabProps } from './common';

const LATER = 'Play on a little, save in the game, then copy your saves again; it may read fine then.';

type Lv = { value: number; max: number };
type World = {
  clock?: { hour?: number; minute?: number } | null;
  health?: number;
  healthMax?: number;
  armour?: number;
  armourMax?: number;
  levels: { problem: string | null; characters: { key: Who; levels: Partial<Record<LevelKey, Lv>> }[] } | null;
  growth: { max: number; problem: string | null; characters: { key: Who; capacities: Partial<Record<GrowthKey, { value: number; max: number }>> }[] } | null;
  player: {
    skillMax: number;
    characters: { key: Who; skills: number[]; meter: number; attributesProblem: string | null; vest?: Vest }[];
  } | null;
  fog: { mapTotal: number; missing: number | unknown[]; problem: string | null } | null;
};

/** A character's armour vest (engine player.py): state worn / stored / can_add / no_vest / unknown. */
type Vest = { state: string; armour: number | null; max: number | null; owned: boolean | null; canWear?: boolean; canRemove?: boolean; removeProblem?: string | null };

const LEVELS: LevelKey[] = ['muscle', 'cardio', 'focus'];
const GROWTH: GrowthKey[] = ['healthmax', 'staminamax', 'meleestaminamax', 'specialabilitymax'];

export function Character({ slot, draft, setDraft, safe }: TabProps) {
  const { data, error, loading } = useLoad<World>('/api/world' + q(slot.file));
  const [who, setWho] = useState<Who>('lucia');
  if (loading) return <Loading />;
  if (error || !data) return <Unavailable why={error} />;

  const w = draft.world;
  const setW = (fn: (w: WorldEdit) => WorldEdit) => setDraft((d) => ({ ...d, world: fn(d.world) }));
  const lv = data.levels?.characters.find((c) => c.key === who)?.levels;
  const gr = data.growth?.characters.find((c) => c.key === who)?.capacities;
  const pl = data.player?.characters.find((c) => c.key === who);
  const missing = typeof data.fog?.missing === 'number' ? data.fog.missing : Array.isArray(data.fog?.missing) ? data.fog!.missing.length : null;

  const setLevel = (k: LevelKey, v: number | undefined) =>
    setW((x) => {
      const mine = { ...(x.levels?.[who] ?? {}) };
      if (v === undefined) delete mine[k];
      else mine[k] = v;
      return { ...x, levels: { ...x.levels, [who]: mine } };
    });
  const setGrowth = (k: GrowthKey, v: number | undefined) =>
    setW((x) => {
      const mine = { ...(x.growth?.[who] ?? {}) };
      if (v === undefined) delete mine[k];
      else mine[k] = v;
      return { ...x, growth: { ...x.growth, [who]: mine } };
    });

  return (
    <div className="flex flex-col gap-10">
      <WhoSwitch who={who} onWho={setWho} />

      <Section
        title="Levels"
        note="The levels the game shows on the character screen. Strength goes to 5, cardio and focus to 4."
        action={
          lv && !data.levels?.problem ? (
            <Button variant="secondary" size="sm" onClick={() => LEVELS.forEach((k) => lv[k] && setLevel(k, lv[k]!.max))}>
              Max all
            </Button>
          ) : undefined
        }
      >
        {!lv || data.levels?.problem ? (
          <Unavailable why={`This save doesn’t keep ${whoName(who)}’s levels in a way the editor can change, so they’re left alone. ${LATER}`} />
        ) : (
          <div className="flex flex-col gap-4">
            {LEVELS.map((k) => {
              const cur = lv[k];
              if (!cur) return null;
              const pick = w.levels?.[who]?.[k];
              const shown = pick ?? cur.value;
              return (
                <div key={k} className="flex flex-wrap items-center gap-4">
                  <span className="w-24 text-[15px]">{levelName(k)}</span>
                  <div className="flex gap-1.5" role="radiogroup" aria-label={levelName(k)}>
                    {Array.from({ length: cur.max + 1 }, (_, i) => (
                      <button
                        key={i}
                        role="radio"
                        aria-checked={shown === i}
                        onClick={() => setLevel(k, i === cur.value ? undefined : i)}
                        className={cn(
                          'tabular grid size-10 place-items-center rounded-[10px] border font-mono text-[14px] transition-colors',
                          i <= shown ? 'border-ink bg-ink text-bg' : 'border-line bg-surface text-muted-foreground hover:border-line-strong',
                          pick !== undefined && i === shown && 'ring-2 ring-select ring-offset-2 ring-offset-bg',
                        )}
                      >
                        {i + 1}
                      </button>
                    ))}
                  </div>
                  {pick !== undefined && <span className="text-[13px] text-muted-foreground">was {cur.value + 1}</span>}
                </div>
              );
            })}
          </div>
        )}
      </Section>

      <Section
        title="Bars"
        note="How long each bar is on screen, from 0 to 100."
        action={
          gr && !data.growth?.problem ? (
            <Button variant="secondary" size="sm" onClick={() => GROWTH.forEach((k) => gr[k] && setGrowth(k, gr[k]!.max))}>
              Fill all
            </Button>
          ) : undefined
        }
      >
        {!gr || data.growth?.problem ? (
          <Unavailable why={`This save doesn’t keep ${whoName(who)}’s bars in a way the editor can change, so they’re left alone. ${LATER}`} />
        ) : (
          <div className="flex flex-col gap-5">
            {GROWTH.map((k) => {
              const cur = gr[k];
              if (!cur) return null;
              const v = w.growth?.[who]?.[k] ?? cur.value;
              return (
                <div key={k} className="grid items-center gap-4 sm:grid-cols-[8rem_minmax(0,1fr)_3rem]">
                  <label htmlFor={`g-${who}-${k}`} className="text-[15px]">
                    {GROWTH_NAME[k]}
                  </label>
                  <input
                    id={`g-${who}-${k}`}
                    type="range"
                    min={0}
                    max={cur.max}
                    value={v}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      setGrowth(k, n === cur.value ? undefined : n);
                    }}
                    className="w-full accent-[var(--ink)]"
                  />
                  <span className="tabular text-right font-mono text-[14px]">{v}</span>
                </div>
              );
            })}
          </div>
        )}
      </Section>

      <Section title="Skills">
        {!pl || pl.attributesProblem ? (
          <Unavailable why={`This save doesn’t keep ${whoName(who)}’s skills in a way the editor can change, so they’re left alone. ${LATER}`} />
        ) : (
          <div className="flex flex-col">
            <PickRow
              title="Raise every skill to 99"
              note={`Driving, shooting, flying and the rest. Now ${Math.min(...pl.skills)}–${Math.max(...pl.skills)}. Only ever raises.`}
              on={w[who]?.skills === 99}
              onToggle={() => setW((x) => ({ ...x, [who]: { ...x[who], skills: x[who]?.skills === 99 ? undefined : 99 } }))}
            />
            <PickRow
              title="Fill the special ability meter"
              note={`Now ${pl.meter} of 100.`}
              on={w[who]?.meter === 'full'}
              disabled={pl.meter >= 100}
              why="It’s already full. Use the ability in the game and it can be filled again."
              onToggle={() => setW((x) => ({ ...x, [who]: { ...x[who], meter: x[who]?.meter ? undefined : 'full' } }))}
            />
          </div>
        )}
      </Section>

      {pl?.vest && <VestSection who={who} vest={pl.vest} edit={w[who] ?? {}} safe={safe} set={(k, on) => setW((x) => ({ ...x, [who]: { ...x[who], [k]: on ? true : undefined } }))} />}

      <Section title="Health, armour and the world" note="These apply to both characters.">
        <div className="flex flex-col">
          {data.health != null && (
            <PickRow
              title="Overpowered health"
              note={`Sets health to ${data.healthMax ?? 250}, the game's own maximum. Now ${data.health}.`}
              on={w.health != null}
              onToggle={() => setW((x) => ({ ...x, health: x.health != null ? undefined : data.healthMax ?? 250 }))}
            />
          )}
          {data.armour != null && (
            <PickRow
              title="Full armour"
              note="Every armour piece both characters wear, filled up."
              on={w.armour === 'full'}
              onToggle={() => setW((x) => ({ ...x, armour: x.armour ? undefined : 'full' }))}
            />
          )}
          {data.fog && !data.fog.problem && (
            <PickRow
              title="Reveal the whole map"
              note={missing != null ? `${missing} of ${data.fog.mapTotal} map areas are still hidden.` : 'Clears the fog everywhere.'}
              on={w.fog === 'known'}
              disabled={missing === 0}
              why="The whole map is already uncovered in this save."
              onToggle={() => setW((x) => ({ ...x, fog: x.fog ? undefined : 'known' }))}
            />
          )}
          {data.fog?.problem && (
            <div className="border-b border-line py-4">
              <span className="text-[15px] font-medium text-muted-foreground">Reveal the whole map</span>
              <Why className="mt-1">This save keeps the map in a way the editor doesn’t recognise, so it’s left alone. {LATER}</Why>
            </div>
          )}
          {data.clock && (
            <div className="flex items-center gap-5 py-4">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <label htmlFor="clock" className="text-[15px] font-medium">
                  Time of day
                </label>
                <span className="text-[13px] text-muted-foreground">Where the clock is when the save loads. The date stays the same.</span>
              </div>
              <select
                id="clock"
                value={w.time ? w.time.hour : ''}
                onChange={(e) => setW((x) => ({ ...x, time: e.target.value === '' ? undefined : { hour: Number(e.target.value), minute: 0 } }))}
                className="h-10 rounded-[10px] border border-line bg-surface px-3 text-[14px]"
              >
                <option value="">Keep {String(data.clock.hour ?? 0).padStart(2, '0')}:{String(data.clock.minute ?? 0).padStart(2, '0')}</option>
                {Array.from({ length: 24 }, (_, h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, '0')}:00
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </Section>
    </div>
  );
}

/** The armour vest: give it its armour, put it on, or take it away (so a new vest can be bought in a new colour). */
function VestSection({ who, vest, edit, safe, set }: { who: Who; vest: Vest; edit: CharEdit; safe: boolean; set: (k: 'vest' | 'wearVest' | 'removeVest', on: boolean) => void }) {
  const name = whoName(who);
  const stateText =
    vest.state === 'worn'
      ? `${name} is wearing the vest${vest.armour != null ? `, ${vest.armour} of ${vest.max ?? 150} armour` : ''}.`
      : vest.state === 'stored'
        ? `${name} owns a vest that isn’t on, and it keeps its armour.`
        : vest.state === 'can_add'
          ? `${name} owns a vest with no armour.`
          : vest.state === 'no_vest'
            ? `${name} has no vest. Buy one in the game first.`
            : `The editor can’t tell what ${name}’s vest is doing in this save.`;
  return (
    <Section title="Body armour" note={stateText}>
      <div className="flex flex-col">
        {vest.state === 'can_add' && (
          <PickRow
            title="Give the vest full armour"
            note="150 armour on the vest you own. The game shows it once you put the vest on at a wardrobe. Tested on a PS5."
            on={!!edit.vest}
            disabled={!!edit.removeVest}
            why="You picked removing the body armour, which takes the vest away."
            onToggle={() => set('vest', !edit.vest)}
          />
        )}
        {vest.canWear && (
          <PickRow
            title="Put the vest on"
            note="Wears the vest in the save, so its armour shows as soon as it loads. Experimental: not tested on a PS5 yet."
            on={!!edit.wearVest}
            disabled={safe || !!edit.removeVest}
            why={safe ? 'Turn on Experimental features at the top to use this.' : 'You picked removing the body armour, which takes the vest away.'}
            onToggle={() => set('wearVest', !edit.wearVest)}
          />
        )}
        {(vest.canRemove || vest.removeProblem) && (
          <PickRow
            title="Remove body armour"
            note="Takes every vest and its armour away, as before the first vest. The game won’t let you change a vest’s colour once you own one, so this lets you buy a new vest and pick its colour. Experimental: not tested on a PS5 yet."
            on={!!edit.removeVest}
            disabled={safe || !vest.canRemove || !!edit.vest || !!edit.wearVest}
            why={
              safe
                ? 'Turn on Experimental features at the top to use this.'
                : !vest.canRemove
                  ? 'This save keeps the vest in a way the editor doesn’t recognise, so it’s left alone.'
                  : 'Untick giving the vest armour or putting it on first: those keep the vest.'
            }
            onToggle={() => set('removeVest', !edit.removeVest)}
          />
        )}
        {vest.state !== 'can_add' && !vest.canWear && !vest.canRemove && !vest.removeProblem && <Why className="py-3">Nothing to change here for {name} right now.</Why>}
      </div>
    </Section>
  );
}
