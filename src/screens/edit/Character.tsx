import { useEffect, useState } from 'react';
import { Button } from '../../components/ui';
import { cn } from '../../lib/cn';
import { GROWTH_NAME, levelName, rawKey, whoName, withRaw, type CharEdit, type GrowthKey, type LevelKey, type Who, type WorldEdit } from '../../lib/draft';
import { useLoad } from '../../lib/engine';
import { MONEY_CHEATED, readMoneyCheated, SIMPLE } from '../../lib/savedata';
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
    profileMin?: number;
    profileMax?: number;
    profileNewGame?: number;
    relationshipForceLevel?: number;
    characters: { key: Who; skills: number[]; meter: number; profile?: number | null; attributesProblem: string | null; vest?: Vest }[];
    relationship?: { value: number | null; lowerCap: number; cap: number; level?: number; problem: string | null } | null;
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
  const [cheated, setCheated] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void readMoneyCheated(slot.file).then((v) => live && setCheated(v));
    return () => {
      live = false;
    };
  }, [slot.file]);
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

      {pl && pl.profile != null && !pl.attributesProblem && data.player?.profileMin != null && (
        <Section
          title="Criminal profile"
          note={`The score behind the Professional, Hardened, Violent, Psycho and Irredeemable profiles in the Jason & Lucia menu. Which score gives which profile isn’t known yet. A new game starts at ${data.player.profileNewGame ?? -25}. ${who === 'jason' ? 'Tested on a PS5 (Jason showed as Professional after the edit).' : 'Experimental for Lucia: not confirmed on a PS5 yet — a high level can hold her profile.'}`}
        >
          <NumberSlider
            id={`profile-${who}`}
            label="Score"
            min={data.player.profileMin}
            max={data.player.profileMax ?? 0.25}
            step={0.25}
            now={Math.round(pl.profile * 100) / 100}
            value={w[who]?.profile}
            disabled={who === 'lucia' && safe}
            why="Turn on Experimental features at the top to change this."
            onChange={(v) => setW((x) => ({ ...x, [who]: { ...x[who], profile: v } }))}
          />
        </Section>
      )}

      {pl?.vest && <VestSection who={who} vest={pl.vest} edit={w[who] ?? {}} safe={safe} set={(k, on) => setW((x) => ({ ...x, [who]: { ...x[who], [k]: on ? true : undefined } }))} />}

      {data.player?.relationship && data.player.relationship.value != null && (
        <RelationshipSection
          r={data.player.relationship as Required<NonNullable<NonNullable<World['player']>['relationship']>> & { value: number }}
          force={data.player.relationshipForceLevel ?? 4}
          w={w}
          safe={safe}
          setW={setW}
        />
      )}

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
          {cheated != null && cheated !== '0' && (
            <PickRow
              title="Clear the money cheat mark"
              note="The game marks a save when money was cheated in. This sets that one mark back to 0, as in a save that was never edited. Other cheat marks and trophies aren't touched."
              on={!!draft.raw?.[rawKey(SIMPLE.section, [...SIMPLE.path, MONEY_CHEATED])]}
              onToggle={() =>
                setDraft((d) =>
                  d.raw?.[rawKey(SIMPLE.section, [...SIMPLE.path, MONEY_CHEATED])]
                    ? withRaw(d, [{ section: SIMPLE.section, path: [...SIMPLE.path, MONEY_CHEATED], value: cheated, newValue: Number(cheated), label: 'Money cheat mark', group: 'World' }])
                    : withRaw(d, [{ section: SIMPLE.section, path: [...SIMPLE.path, MONEY_CHEATED], value: cheated, newValue: 0, label: 'Money cheat mark', group: 'World' }]),
                )
              }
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
            note="Takes every vest and its armour away, as before the first vest. The game won’t let you change a vest’s colour once you own one, so this lets you buy a new vest and pick its colour. Tested on a PS5."
            on={!!edit.removeVest}
            disabled={!vest.canRemove || !!edit.vest || !!edit.wearVest}
            why={
              !vest.canRemove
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

/** A score with a slider, showing what it is now; picking the current value again drops the change. */
function NumberSlider(props: { id: string; label: string; min: number; max: number; step: number; now: number; value: number | undefined; disabled?: boolean; why?: string; onChange: (v: number | undefined) => void }) {
  const { id, label, min, max, step, now, value, disabled, why, onChange } = props;
  const v = value ?? now;
  return (
    <div className="flex flex-col gap-2">
      <div className="grid items-center gap-4 sm:grid-cols-[8rem_minmax(0,1fr)_4rem]">
        <label htmlFor={id} className="text-[15px]">
          {label}
        </label>
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={v}
          disabled={disabled}
          onChange={(e) => {
            const n = Number(e.target.value);
            onChange(n === now ? undefined : n);
          }}
          className="w-full accent-[var(--ink)] disabled:opacity-50"
        />
        <span className="tabular text-right font-mono text-[14px]">{v}</span>
      </div>
      {value !== undefined && <span className="text-[13px] text-muted-foreground">was {now}</span>}
      {disabled && why && <Why>{why}</Why>}
    </div>
  );
}

type Rel = { value: number; lowerCap: number; cap: number; level?: number; problem: string | null };

/** Jason and Lucia's relationship: a score within the caps the story allows now, or, while the story has it locked or
 *  switched off, the engine's override that unlocks it and maxes it out (experimental). */
function RelationshipSection({ r, force, w, safe, setW }: { r: Rel; force: number; w: WorldEdit; safe: boolean; setW: (fn: (w: WorldEdit) => WorldEdit) => void }) {
  if (r.problem === 'relationship_locked' || r.problem === 'relationship_disabled')
    return (
      <Section
        title="Jason and Lucia"
        note={`Their relationship is ${r.value} now. The story has ${r.problem === 'relationship_locked' ? 'locked it' : 'switched it off'} at this point, so the score can’t be set.`}
      >
        <PickRow
          title={`Unlock it and max it out (${force} of ${force})`}
          note="Clears the lock, sets the score to the story’s cap and the level to the top one. Works on a PS5 until the game locks it again (replaying the final mission does). Experimental."
          on={!!w.relationshipForce}
          disabled={safe}
          why="Turn on Experimental features at the top to use this."
          onToggle={() => setW((x) => ({ ...x, relationshipForce: x.relationshipForce ? undefined : true, relationship: undefined }))}
        />
      </Section>
    );
  if (r.problem) return null;
  return (
    <Section title="Jason and Lucia" note={`Their relationship score. At this point in the story the game keeps it from ${r.lowerCap} to ${r.cap}. The level the game shows is kept as it is.`}>
      <NumberSlider
        id="relationship"
        label="Relationship"
        min={r.lowerCap}
        max={r.cap}
        step={1}
        now={r.value}
        value={w.relationship}
        onChange={(v) => setW((x) => ({ ...x, relationship: v }))}
      />
    </Section>
  );
}
