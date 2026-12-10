import { Brain, Dumbbell, Fingerprint, Globe, HeartPulse, Shield, Sparkles, Users } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import { rise } from '../../kit/motion';
import { cn } from '../../lib/cn';
import { GROWTH_NAME, levelName, rawKey, whoName, withRaw, type CharEdit, type GrowthKey, type LevelKey, type Who, type WorldEdit } from '../../lib/draft';
import { useLoad } from '../../lib/engine';
import { MONEY_CHEATED, readMoneyCheated, SIMPLE } from '../../lib/savedata';
import { q } from '../../lib/sg';
import { Group, List, ListRow, Loading, MoreOptions, PickRow, QuickCard, QuickPicks, Unavailable, WhoSwitch, Why, type TabProps } from './common';

const LATER = 'Play on a little, save in the game, then copy your saves again; it may read fine then.';

type Lv = { value: number; max: number };
/** What /api/world says about the characters and the world (also read by the Overview). */
export type CharWorld = {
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
type World = CharWorld;

/** A character's armour vest (engine player.py): state worn / stored / can_add / no_vest / unknown. */
type Vest = { state: string; armour: number | null; max: number | null; owned: boolean | null; canWear?: boolean; canRemove?: boolean; removeProblem?: string | null };

export const LEVELS: LevelKey[] = ['muscle', 'cardio', 'focus'];
const GROWTH: GrowthKey[] = ['healthmax', 'staminamax', 'meleestaminamax', 'specialabilitymax'];
const LEVEL_ICON = { muscle: Dumbbell, cardio: HeartPulse, focus: Brain } as const;

/* ─── The Character tab's draft writes for "max", shared with the Overview's quick picks ─── */

type Levels = Partial<Record<LevelKey, Lv>>;

/** The levels of a character that aren't at the top yet. */
const openLevels = (lv: Levels) => LEVELS.filter((k) => lv[k] && lv[k]!.value < lv[k]!.max);

/** Picked: every level of `who` that can go up is picked at its top. */
export const levelsMaxed = (w: WorldEdit, who: Who, lv: Levels) => {
  const open = openLevels(lv);
  return open.length > 0 && open.every((k) => w.levels?.[who]?.[k] === lv[k]!.max);
};

/** "Max all": every level of `who` set to its top, as the tab's own Max all does; with `on` false, those picks dropped. */
export function withMaxLevels(w: WorldEdit, who: Who, lv: Levels, on: boolean): WorldEdit {
  const mine = { ...(w.levels?.[who] ?? {}) };
  for (const k of LEVELS) {
    if (!lv[k]) continue;
    if (on) mine[k] = lv[k]!.max;
    else delete mine[k];
  }
  return { ...w, levels: { ...w.levels, [who]: mine } };
}

/** "Raise every skill to 99" for `who`, on or off. */
export const withSkills = (w: WorldEdit, who: Who, on: boolean): WorldEdit => ({ ...w, [who]: { ...w[who], skills: on ? 99 : undefined } });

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
  const name = whoName(who);
  const setW = (fn: (w: WorldEdit) => WorldEdit) => setDraft((d) => ({ ...d, world: fn(d.world) }));
  const lv = data.levels?.characters.find((c) => c.key === who)?.levels;
  const gr = data.growth?.characters.find((c) => c.key === who)?.capacities;
  const pl = data.player?.characters.find((c) => c.key === who);
  const missing = typeof data.fog?.missing === 'number' ? data.fog.missing : Array.isArray(data.fog?.missing) ? data.fog!.missing.length : null;
  const lvOk = !!lv && !data.levels?.problem;
  const plOk = !!pl && !pl.attributesProblem;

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

  const mineW = w[who] ?? {};
  const showProfile = !!pl && pl.profile != null && !pl.attributesProblem && data.player?.profileMin != null;
  const showRel = !!data.player?.relationship && data.player.relationship.value != null && (!data.player.relationship.problem || data.player.relationship.problem === 'relationship_locked' || data.player.relationship.problem === 'relationship_disabled');
  const showWorld = (cheated != null && cheated !== '0') || !!data.clock || !!data.fog?.problem;
  const moreCount = 1 + (showProfile ? 1 : 0) + (pl?.vest ? 1 : 0) + (showRel ? 1 : 0) + (showWorld ? 1 : 0);
  const morePicked =
    Object.keys(w.growth?.[who] ?? {}).length +
    (mineW.profile !== undefined ? 1 : 0) +
    (mineW.vest ? 1 : 0) +
    (mineW.wearVest ? 1 : 0) +
    (mineW.removeVest ? 1 : 0) +
    (w.relationship !== undefined || w.relationshipForce ? 1 : 0) +
    (w.time ? 1 : 0) +
    (draft.raw?.[rawKey(SIMPLE.section, [...SIMPLE.path, MONEY_CHEATED])] ? 1 : 0);

  // The quick picks' now → after, in plain words.
  const lvKeys = lvOk ? LEVELS.filter((k) => lv![k]) : [];
  const lvSaved = lvKeys.reduce((s, k) => s + lv![k]!.value + 1, 0);
  const lvTop = lvKeys.reduce((s, k) => s + lv![k]!.max + 1, 0);
  const lvOn = lvOk && levelsMaxed(w, who, lv!);
  const anyLvPick = Object.keys(w.levels?.[who] ?? {}).length > 0;

  return (
    <div className="flex flex-col gap-8">
      <motion.div variants={rise} className="flex flex-wrap items-center gap-3">
        <WhoSwitch who={who} onWho={setWho} />
        <span className="text-[13.5px] text-muted-foreground">Levels, skills and armour are picked for {name}. Health and the map go for both.</span>
      </motion.div>

      <motion.div variants={rise}>
        <QuickPicks>
          {lvOk && (
            <QuickCard
              icon={Dumbbell}
              title={`Max ${name}’s levels`}
              note="Strength, cardio and focus, each to its top."
              now={`${lvSaved} of ${lvTop} levels`}
              after={`${lvTop} of ${lvTop}`}
              on={lvOn}
              disabled={!openLevels(lv!).length && !anyLvPick}
              why={`${name}’s levels are already at the top.`}
              onToggle={() => setW((x) => withMaxLevels(x, who, lv!, !levelsMaxed(x, who, lv!)))}
            />
          )}
          {plOk && (
            <QuickCard
              icon={Sparkles}
              title={`Every skill to 99 for ${name}`}
              note="Driving, shooting, flying and the rest. Only ever raises."
              now={`Skills ${Math.min(...pl!.skills)}–${Math.max(...pl!.skills)}`}
              after="99"
              on={mineW.skills === 99}
              onToggle={() => setW((x) => withSkills(x, who, x[who]?.skills !== 99))}
            />
          )}
          {data.health != null && (
            <QuickCard
              icon={HeartPulse}
              title="Overpowered health"
              note="The game’s own maximum, for both characters."
              now={`Health ${data.health}`}
              after={`${data.healthMax ?? 250}`}
              on={w.health != null}
              onToggle={() => setW((x) => ({ ...x, health: x.health != null ? undefined : data.healthMax ?? 250 }))}
            />
          )}
          {data.armour != null && (
            <QuickCard
              icon={Shield}
              title="Full armour"
              note="Every armour piece both characters wear, filled up."
              now={`Armour ${data.armour}${data.armourMax ? ` of ${data.armourMax}` : ''}`}
              after="Full"
              on={w.armour === 'full'}
              onToggle={() => setW((x) => ({ ...x, armour: x.armour ? undefined : 'full' }))}
            />
          )}
        </QuickPicks>
      </motion.div>

      <motion.div variants={rise}>
        <Group
          title={`${name}’s levels`}
          note="The levels the game shows on the character screen. Strength goes to 5, cardio and focus to 4."
          action={
            lvOk ? (
              <button type="button" className={LINK} onClick={() => LEVELS.forEach((k) => lv![k] && setLevel(k, lv![k]!.max))}>
                Max all
              </button>
            ) : undefined
          }
        >
          {!lvOk ? (
            <Unavailable why={`This save doesn’t keep ${name}’s levels in a way the editor can change, so they’re left alone. ${LATER}`} />
          ) : (
            <List>
              {LEVELS.map((k) => {
                const cur = lv![k];
                if (!cur) return null;
                const pick = w.levels?.[who]?.[k];
                const shown = pick ?? cur.value;
                const top = cur.max + 1;
                return (
                  <ListRow
                    key={k}
                    icon={LEVEL_ICON[k]}
                    title={levelName(k)}
                    picked={pick !== undefined}
                    now={`Level ${cur.value + 1} of ${top}`}
                    after={pick !== undefined ? `${pick + 1} of ${top}` : undefined}
                    right={
                      <div className="flex gap-0.5 rounded-full border border-line bg-subtle p-0.5" role="radiogroup" aria-label={`${levelName(k)} level`}>
                        {Array.from({ length: top }, (_, i) => (
                          <button
                            key={i}
                            type="button"
                            role="radio"
                            aria-checked={shown === i}
                            aria-label={`Level ${i + 1}`}
                            onClick={() => setLevel(k, i === cur.value ? undefined : i)}
                            className={cn(
                              'tabular grid h-7 min-w-8 place-items-center rounded-full px-2 text-[13px] font-medium transition-[background-color,color,box-shadow] duration-200',
                              shown === i
                                ? pick !== undefined
                                  ? 'bg-primary text-primary-foreground shadow-[var(--lift-1)]'
                                  : 'bg-panel text-foreground shadow-[var(--lift-1)]'
                                : i < shown
                                  ? 'text-foreground hover:bg-panel'
                                  : 'text-faint hover:bg-panel hover:text-foreground',
                            )}
                          >
                            {i + 1}
                          </button>
                        ))}
                      </div>
                    }
                  />
                );
              })}
            </List>
          )}
        </Group>
      </motion.div>

      <motion.div variants={rise}>
        <Group title="Also popular">
          <Rows>
            {plOk ? (
              <PickRow
                title={`Fill ${name}’s special ability meter`}
                note={`Now ${pl!.meter} of 100.`}
                on={w[who]?.meter === 'full'}
                disabled={pl!.meter >= 100}
                why="It’s already full. Use the ability in the game and it can be filled again."
                onToggle={() => setW((x) => ({ ...x, [who]: { ...x[who], meter: x[who]?.meter ? undefined : 'full' } }))}
              />
            ) : (
              <div className="border-b border-line py-3.5 first:pt-1 last:border-b-0 last:pb-1">
                <span className="text-[14.5px] font-medium text-muted-foreground">Skills and the special ability meter</span>
                <Why className="mt-1">This save doesn’t keep {name}’s skills in a way the editor can change, so they’re left alone. {LATER}</Why>
              </div>
            )}
            {data.fog && !data.fog.problem && (
              <PickRow
                title="Reveal the whole map"
                note={missing != null ? `${missing} of ${data.fog.mapTotal} map areas are still hidden. For both characters.` : 'Clears the fog everywhere.'}
                on={w.fog === 'known'}
                disabled={missing === 0}
                why="The whole map is already uncovered in this save."
                onToggle={() => setW((x) => ({ ...x, fog: x.fog ? undefined : 'known' }))}
              />
            )}
          </Rows>
        </Group>
      </motion.div>

      <motion.div variants={rise}>
        <MoreOptions id="character" count={moreCount} picked={morePicked}>
          <div className="flex flex-col gap-8">
            <Group
              title={`${name}’s bars`}
              note="How long each bar is on screen, from 0 to 100."
              action={
                gr && !data.growth?.problem ? (
                  <button type="button" className={LINK} onClick={() => GROWTH.forEach((k) => gr[k] && setGrowth(k, gr[k]!.max))}>
                    Fill all
                  </button>
                ) : undefined
              }
            >
              {!gr || data.growth?.problem ? (
                <Unavailable why={`This save doesn’t keep ${name}’s bars in a way the editor can change, so they’re left alone. ${LATER}`} />
              ) : (
                <List>
                  {GROWTH.map((k) => {
                    const cur = gr[k];
                    if (!cur) return null;
                    const pick = w.growth?.[who]?.[k];
                    const v = pick ?? cur.value;
                    return (
                      <div key={k} className={cn('grid items-center gap-x-5 gap-y-2 border-b border-line px-5 py-4 transition-colors duration-300 last:border-b-0 sm:grid-cols-[9rem_minmax(0,1fr)_auto]', pick !== undefined && 'bg-select-soft/50')}>
                        <label htmlFor={`g-${who}-${k}`} className="text-[15px] font-medium">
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
                          className="w-full accent-[var(--primary)]"
                        />
                        <span className="tabular min-w-[5.5rem] text-right text-[14px]">
                          {pick !== undefined ? (
                            <>
                              <span className="text-muted-foreground line-through decoration-line-strong">{cur.value}</span> <span className="text-faint">→</span> <span className="font-semibold text-select">{pick}</span>
                            </>
                          ) : (
                            <span className="font-medium">{cur.value}</span>
                          )}
                        </span>
                      </div>
                    );
                  })}
                </List>
              )}
            </Group>

            {pl && pl.profile != null && !pl.attributesProblem && data.player?.profileMin != null && (
              <Group
                title={
                  <>
                    <Fingerprint className="size-4 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
                    {name}’s criminal profile
                  </>
                }
                note={`The score behind the Professional, Hardened, Violent, Psycho and Irredeemable profiles in the Jason & Lucia menu. Which score gives which profile isn’t known yet. A new game starts at ${data.player.profileNewGame ?? -25}. ${who === 'jason' ? 'Tested on a PS5 (Jason showed as Professional after the edit).' : 'Experimental for Lucia: not confirmed on a PS5 yet — a high level can hold her profile.'}`}
              >
                <List className="px-5 py-4">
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
                </List>
              </Group>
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

            {showWorld ? (
              <Group
                title={
                  <>
                    <Globe className="size-4 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
                    The world
                  </>
                }
                note="These apply to both characters."
              >
                <Rows>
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
                  {data.fog?.problem && (
                    <div className="border-b border-line py-3.5 first:pt-1 last:border-b-0 last:pb-1">
                      <span className="text-[14.5px] font-medium text-muted-foreground">Reveal the whole map</span>
                      <Why className="mt-1">This save keeps the map in a way the editor doesn’t recognise, so it’s left alone. {LATER}</Why>
                    </div>
                  )}
                  {data.clock && (
                    <div className="flex items-center gap-5 py-3.5 first:pt-1 last:pb-1">
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <label htmlFor="clock" className="text-[14.5px] font-medium">
                          Time of day
                        </label>
                        <span className="text-[13px] text-muted-foreground">Where the clock is when the save loads. The date stays the same.</span>
                      </div>
                      <select
                        id="clock"
                        value={w.time ? w.time.hour : ''}
                        onChange={(e) => setW((x) => ({ ...x, time: e.target.value === '' ? undefined : { hour: Number(e.target.value), minute: 0 } }))}
                        className="h-9 rounded-full border border-line-strong bg-panel px-3 text-[13.5px] outline-none focus:border-primary/60 focus:ring-4 focus:ring-select-soft"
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
                </Rows>
              </Group>
            ) : null}
          </div>
        </MoreOptions>
      </motion.div>
    </div>
  );
}

const LINK = 'text-[13.5px] font-medium text-select transition-opacity hover:opacity-80';

/** Switch rows (PickRow) in one white list card. */
function Rows({ children }: { children: ReactNode }) {
  return <List className="px-5 py-3">{children}</List>;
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
    <Group
      title={
        <>
          <Shield className="size-4 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
          {name}’s body armour
        </>
      }
      note={stateText}
    >
      <Rows>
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
        {vest.state !== 'can_add' && !vest.canWear && !vest.canRemove && !vest.removeProblem && <Why className="py-2">Nothing to change here for {name} right now.</Why>}
      </Rows>
    </Group>
  );
}

/** A score with a slider, showing what it is now; picking the current value again drops the change. */
function NumberSlider(props: { id: string; label: string; min: number; max: number; step: number; now: number; value: number | undefined; disabled?: boolean; why?: string; onChange: (v: number | undefined) => void }) {
  const { id, label, min, max, step, now, value, disabled, why, onChange } = props;
  const v = value ?? now;
  return (
    <div className="flex flex-col gap-2">
      <div className="grid items-center gap-x-5 gap-y-2 sm:grid-cols-[9rem_minmax(0,1fr)_auto]">
        <label htmlFor={id} className="text-[15px] font-medium">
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
          className="w-full accent-[var(--primary)] disabled:opacity-50"
        />
        <span className="tabular min-w-[5.5rem] text-right text-[14px]">
          {value !== undefined ? (
            <>
              <span className="text-muted-foreground line-through decoration-line-strong">{now}</span> <span className="text-faint">→</span> <span className="font-semibold text-select">{value}</span>
            </>
          ) : (
            <span className="font-medium">{v}</span>
          )}
        </span>
      </div>
      {disabled && why && <Why>{why}</Why>}
    </div>
  );
}

type Rel = { value: number; lowerCap: number; cap: number; level?: number; problem: string | null };

/** Jason and Lucia's relationship: a score within the caps the story allows now, or, while the story has it locked or
 *  switched off, the engine's override that unlocks it and maxes it out (experimental). */
function RelationshipSection({ r, force, w, safe, setW }: { r: Rel; force: number; w: WorldEdit; safe: boolean; setW: (fn: (w: WorldEdit) => WorldEdit) => void }) {
  const title = (
    <>
      <Users className="size-4 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
      Jason and Lucia
    </>
  );
  if (r.problem === 'relationship_locked' || r.problem === 'relationship_disabled')
    return (
      <Group title={title} note={`Their relationship is ${r.value} now. The story has ${r.problem === 'relationship_locked' ? 'locked it' : 'switched it off'} at this point, so the score can’t be set.`}>
        <Rows>
          <PickRow
            title={`Unlock it and max it out (${force} of ${force})`}
            note="Clears the lock, sets the score to the story’s cap and the level to the top one. Works on a PS5 until the game locks it again (replaying the final mission does). Experimental."
            on={!!w.relationshipForce}
            disabled={safe}
            why="Turn on Experimental features at the top to use this."
            onToggle={() => setW((x) => ({ ...x, relationshipForce: x.relationshipForce ? undefined : true, relationship: undefined }))}
          />
        </Rows>
      </Group>
    );
  if (r.problem) return null;
  return (
    <Group title={title} note={`Their relationship score. At this point in the story the game keeps it from ${r.lowerCap} to ${r.cap}. The level the game shows is kept as it is.`}>
      <List className="px-5 py-4">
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
      </List>
    </Group>
  );
}

