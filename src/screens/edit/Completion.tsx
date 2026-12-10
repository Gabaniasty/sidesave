import { Car, Check, CircleDot, Dumbbell, Flag, FlaskConical, Flower2, Gauge, Gem, Landmark, ListChecks, Map as MapIcon, PawPrint, Sparkles, Target, Trophy, type LucideIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { Tag } from '../../components/ui';
import { Callout } from '../../kit/Page';
import { Ring } from '../../kit/Loader';
import { pop, rise, stagger } from '../../kit/motion';
import { cn } from '../../lib/cn';
import type { Draft } from '../../lib/draft';
import { useLoad } from '../../lib/engine';
import { CompletionStory, Toggle, type StoryParts } from './CompletionStory';
import { CompletionRepairs, type RepairData } from './CompletionRepairs';
import { api, errorText, q } from '../../lib/sg';
import { ExperimentalTag, Explain, Group, List, ListRow, Loading, MoreOptions, QuickCard, QuickPicks, Unavailable, Why, type TabProps } from './common';

type Line = { key: string; label: string; section?: string; value: number; of: number | null; percent: number; done: boolean };
type After = { key: string; value: number; of: number | null; percent: number; done: boolean };
export type Comp = Record<string, any> & {
  checklist: { lines: Line[]; overall: unknown } | null;
  cheats: { cheats: { id: string; name: string | null; unlocked: boolean }[]; unlocked?: number; storyFlag?: { set: boolean } | null; problem?: string } | null;
};

const pct = (o: unknown): number | null => (typeof o === 'number' ? o : o && typeof o === 'object' ? ((o as any).percent ?? (o as any).value ?? null) : null);
const fmt = (n: number | null) => (n == null ? '—' : `${Math.round(n * 10) / 10}%`);

/** Collectible types the engine has confirmed on a PS5, and the ones it writes only when asked to (collectibles2.py). */
const PROVEN_COLL = ['magazines', 'cards', 'watches'];
const EXPERIMENTAL_COLL = ['bookswaps', 'magazinestyles', 'flamingos', 'scantargets', 'unidentified', 'kenton', 'extras'];
const ALL_COLL = { categories: [...PROVEN_COLL, ...EXPERIMENTAL_COLL], experimental: EXPERIMENTAL_COLL, card_items: 'skip', watch_items: 'skip' };

const keysOf = (x: any): string[] => (Array.isArray(x) ? x.map((y) => (typeof y === 'string' ? y : y?.key)).filter(Boolean) : x && typeof x === 'object' ? Object.keys(x) : []);

/** The game's checklist lines are in capitals: sentence case, keeping the names with their own spelling. */
const sentence = (t: string) => {
  const letters = t.replace(/[^A-Za-z]/g, '');
  if (!letters || letters.replace(/[^A-Z]/g, '').length / letters.length < 0.7) return t;
  return (t.charAt(0) + t.slice(1).toLowerCase())
    .replace(/\bwaink\b/i, 'WAiNK')
    .replace(/\bbret's\b/i, 'Bret’s')
    .replace(/\bkenton\b/i, 'Kenton')
    .replace(/'n'/i, '’n’');
};

/** Each part of the 100% checklist the engine can complete, and the choice it takes (docs/API.md, Completion). */
export const PARTS: { key: string; label: string; note: string; choice: (C: Comp, exp?: boolean) => unknown | null }[] = [
  { key: 'robberies', label: 'Robberies', note: 'Bank jobs, payday loans, smash and grabs, stick ups and vaults.', choice: () => ({ lines: 'all', vaults: 'likely' }) },
  {
    key: 'activities2',
    label: 'Races, ranges and games',
    note: 'Races, race challenges, shooting ranges, drone trials, pool, mini golf and video games: gold where it’s been confirmed on a PS5, the counter elsewhere.',
    // activities2.py: Bret's decks and 'counter_only' lines are refused (save_unverified) unless unverified_ok is set,
    // so they come only with Experimental features, and then the flag goes with them.
    choice: (C, exp) => {
      const lines = (C.activities2?.lines ?? []).filter((l: any) => l.key !== 'vc' && (exp || (l.key !== 'bret' && l.confidence !== 'counter_only')));
      if (!lines.length) return null;
      const unverified = lines.some((l: any) => l.key === 'bret' || l.confidence === 'counter_only');
      return {
        lines: lines.map((l: any) => l.key),
        level: Object.fromEntries(lines.map((l: any) => [l.key, l.confidence === 'verified' ? 'full' : 'counter'])),
        unverified_ok: unverified,
      };
    },
  },
  {
    key: 'fencing',
    label: 'Fencing',
    note: 'Narcotics, jewelry, marked bills and fenced vehicles.',
    choice: (C) => {
      const lines = keysOf(C.fencing?.lines);
      return lines.length ? { lines, character: 'lucia' } : null;
    },
  },
  {
    key: 'collectibles',
    label: 'Collectibles',
    note: 'Magazines, collectible card sets and watches: the sets confirmed on a PS5.',
    // Only the proven categories here: an alias such as "underwater" pulls in experimental types, and the engine then
    // refuses the whole save (save_unproven_format). The experimental ones are their own pick below.
    choice: (C, exp) => {
      if (exp) return ALL_COLL;
      const have = new Set(keysOf(C.collectibles?.categories));
      const cats = PROVEN_COLL.filter((k) => have.size === 0 || have.has(k));
      return cats.length ? { categories: cats, card_items: 'skip', watch_items: 'skip' } : null;
    },
  },
  { key: 'compendium', label: 'Animals and weapons', note: 'Every animal and standard-issue weapon marked discovered in the compendium.', choice: () => ({ groups: ['animals', 'weapons'] }) },
  { key: 'discovery', label: 'Map discovery', note: 'Every place the checklist counts as discovered.', choice: () => ({ categories: 'all' }) },
  { key: 'challenges', label: 'Combat challenges', note: 'Every challenge category.', choice: () => ({ categories: 'all' }) },
  { key: 'gyms', label: 'Gyms', note: 'Every gym session.', choice: () => ({ gyms: 'all' }) },
  { key: 'activities', label: 'Meditation and activities', note: 'Every meditation spot and activity.', choice: () => ({ spots: 'all', character: 'lucia' }) },
  { key: 'hoops', label: 'Basketball hoops', note: 'Every hoop scored.', choice: () => ({ hoops: 'all', scored: true, county_counters: 'update' }) },
  { key: 'vehicles', label: 'Vehicle compendium', note: 'The 200 base-model vehicles.', choice: () => ({ count: 'min' }) },
];

/** Experimental parts: they set the counter and the percentage the way the 100% saves hold them, without the records behind them. */
const EXP_PARTS: { key: string; label: string; note: string; choice: unknown }[] = [
  {
    key: 'gangs',
    label: 'Gang operations cleared (39 / 39)',
    note: 'Sets the counter and its 3 points. The map still shows the operations; clearing one later in the game still counts.',
    choice: { counter_only: true },
  },
  {
    key: 'tasks',
    label: 'Optional tasks (100 / 100)',
    note: 'Sets the counter and its 6 points. The game recounts it from the tasks you’ve really done when you next finish one.',
    choice: { counter_only: true },
  },
];

/** The experimental parts' choices and names, for the Trophies tab. */
export const EXP_CHOICE: Record<string, unknown> = Object.fromEntries(EXP_PARTS.map((p) => [p.key, p.choice]));
export const EXP_LABEL: Record<string, string> = Object.fromEntries(EXP_PARTS.map((p) => [p.key, p.label]));

/** Which pick completes each checklist line. `exp` lines need Experimental features. */
export const COVER: Record<string, { part: string; exp?: boolean; coll?: string }> = {
  bankjobs: { part: 'robberies' }, paydayloans: { part: 'robberies' }, smashngrabs: { part: 'robberies' }, stickups: { part: 'robberies' }, vaults: { part: 'robberies' },
  narcotics: { part: 'fencing' }, jewelry: { part: 'fencing' }, markedbills: { part: 'fencing' }, vehiclesfenced: { part: 'fencing' },
  cardsets: { part: 'collectibles' }, magazines: { part: 'collectibles' }, styles: { part: 'collectibles' },
  waink: { part: 'collectibles', exp: true, coll: 'scantargets' }, underwater: { part: 'collectibles', exp: true, coll: 'scantargets' },
  kenton: { part: 'collectibles', exp: true, coll: 'kenton' },
  flamingos_or_playlists_1: { part: 'collectibles', exp: true, coll: 'flamingos' }, flamingos_or_playlists_2: { part: 'collectibles', exp: true, coll: 'flamingos' },
  meditation: { part: 'activities' }, hoops: { part: 'hoops' }, vehicles: { part: 'vehicles' }, challenges: { part: 'challenges' },
  animals: { part: 'compendium' }, weapons: { part: 'compendium' }, stunts: { part: 'stunts' },
  races: { part: 'activities2' }, racechallenges: { part: 'activities2' }, shootingranges: { part: 'activities2' }, videogames: { part: 'activities2' },
  pool: { part: 'activities2' }, minigolf: { part: 'activities2' }, drones: { part: 'activities2' }, bret: { part: 'activities2', exp: true },
  optionaltasks: { part: 'tasks', exp: true }, gangs: { part: 'gangs', exp: true },
};
const NO_LINE = new Set(['cheats', 'awards', 'missedEvents', 'storyFixes', 'heistPrep', 'hideoutWatches']);
/** Marking every card found and putting cards back are opposite edits (the engine refuses both together). */
const noCardsBack = (d: Draft, coll: unknown): Draft['collRepair'] => {
  const r = d.collRepair;
  if (!r || !(coll as { categories?: string[] } | undefined)?.categories?.includes('cards')) return r;
  const repair = r.repair.filter((x) => x !== 'cards_back');
  return repair.length ? { repair, card_sets: [] } : undefined;
};
const PLAY_WHY: Record<string, string> = {
  story: 'Play the story missions: a save editor can’t finish them safely.',
};

export function Completion({ slot, draft, setDraft, safe }: TabProps) {
  const { data: C, error, loading } = useLoad<Comp>('/api/completion' + q(slot.file));
  const [after, setAfter] = useState<{ overall: number | null; lines: Record<string, After> } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const exp = !safe;

  // the 100% preview's picks: the keys that change no 100% line stay out (upstream checklistPicks)
  const picks = useMemo(() => Object.fromEntries(Object.entries(draft.completion).filter(([k]) => !NO_LINE.has(k))), [draft.completion]);
  const stats = useMemo(() => Object.values(draft.stats ?? {}), [draft.stats]);
  const key = JSON.stringify([picks, stats]);
  useEffect(() => {
    if (!Object.keys(picks).length && !stats.length) return setAfter(null);
    let live = true;
    const t = setTimeout(() => {
      api('/api/preview', { file: slot.file, completion: picks, stats })
        .then((r: any) => live && setAfter(r?.ok ? { overall: pct(r.overall), lines: Object.fromEntries((r.lines ?? []).map((l: After) => [l.key, l])) } : null))
        .catch(() => live && setAfter(null));
    }, 400);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, slot.file]);

  if (loading) return <Loading />;
  if (error || !C) return <Unavailable why={error} />;

  const now = pct(C.checklist?.overall);
  const ready = (k: string) => !!C[k] && !C[k].problem;
  const avail = PARTS.filter((p) => ready(p.key) && p.choice(C, exp) != null);
  const expAvail = EXP_PARTS.filter((p) => ready(p.key));
  const collExp = (draft.completion.collectibles as { experimental?: string[] } | undefined)?.experimental;
  const openStunts = ((C.stunts?.groups ?? []) as { id: string; done: number; count: number }[]).filter((g) => g.done < g.count).map((g) => g.id);

  const set = (k: string, label: string, v: unknown | undefined) =>
    setDraft((d) => {
      const completion = { ...d.completion };
      const completionLabels = { ...d.completionLabels };
      if (v === undefined) delete completion[k];
      else {
        completion[k] = v;
        completionLabels[k] = label;
      }
      return { ...d, completion, completionLabels, collRepair: k === 'collectibles' ? noCardsBack(d, v) : d.collRepair };
    });

  /** Everything that can be completed: every part, every open stunt group, and with Experimental features on, the counters and the experimental collectibles too. */
  const maxAll = async () => {
    setErr(null);
    setBusy(true);
    try {
      const stunt = openStunts.length ? await api<{ edits: Record<string, unknown>[] }>('/api/stunt-edits', { file: slot.file, groups: openStunts }) : { edits: [] };
      setDraft((d): Draft => {
        const completion = { ...d.completion };
        const completionLabels = { ...d.completionLabels };
        for (const p of avail) {
          completion[p.key] = p.choice(C, exp);
          completionLabels[p.key] = p.key === 'collectibles' && exp ? 'All collectibles (experimental)' : p.label;
        }
        if (exp)
          for (const p of expAvail) {
            completion[p.key] = p.choice;
            completionLabels[p.key] = `${p.label} (experimental)`;
          }
        const st = { ...(d.stats ?? {}) };
        for (const e of stunt.edits) st[`${e.group}:${e.row}`] = e as never;
        if (openStunts.length) completion.stuntDiscovery = openStunts;
        return { ...d, completion, completionLabels, stats: st, statsLabel: openStunts.length ? 'All stunt jumps' : d.statsLabel, collRepair: noCardsBack(d, completion.collectibles) };
      });
    } catch (e: any) {
      setErr(errorText(e?.code, e?.detail));
    }
    setBusy(false);
  };
  const clearAll = () =>
    setDraft((d) => {
      const keep = Object.fromEntries(Object.entries(d.completion).filter(([k]) => k === 'cheats' || k === 'awards' || k === 'hideoutWatches'));
      const stats = Object.fromEntries(Object.entries(d.stats ?? {}).filter(([k]) => !/^(jumps|base|bridges|stunt)/.test(k)));
      return { ...d, completion: keep, stats, statsLabel: undefined };
    });

  const covered = (lineKey: string) => {
    const c = COVER[lineKey];
    if (!c) return false;
    if (c.part === 'stunts') return draft.statsLabel === 'All stunt jumps';
    const pick = draft.completion[c.part] as any;
    if (!pick) return false;
    if (c.coll) return !!pick.experimental?.includes(c.coll);
    if (lineKey === 'bret') return !!pick.lines?.includes('bret');
    return true;
  };
  const lines = C.checklist?.lines ?? [];
  const open = lines.filter((l) => !l.done && (l.percent ?? 0) < 100);
  const needExp = open.filter((l) => COVER[l.key]?.exp);
  const playOnly = open.filter((l) => !COVER[l.key]);
  const anyPicked = Object.keys(picks).length > 0 || stats.length > 0;
  const cheats = C.cheats && !C.cheats.problem ? C.cheats : null;
  const cheatsUnlocked = cheats ? (cheats.unlocked ?? cheats.cheats.filter((c) => c.unlocked).length) : 0;

  // What sits under "More options", and how many picks were made in there.
  const live = (x: { problem?: string | null } | null | undefined) => !!x && !x.problem;
  const story = C as StoryParts;
  const hasStory = (live(story.missedEvents) && !!story.missedEvents!.events.length) || (live(story.storyFixes) && !!story.storyFixes!.fixes.length) || (live(story.heistPrep) && !!story.heistPrep!.heists.length);
  const rd = C as RepairData;
  const hasRepairs =
    !!rd.collectibles?.categories?.find((c) => c.key === 'cards')?.setsBack?.teams.some((t) => t.status === 'ready') ||
    !!rd.collectibles?.repairs?.wymanShells?.swept.length ||
    !!rd.collectibles?.repairs?.hideoutWatches?.stuck.length ||
    (live(rd.hideoutWatches) && !!rd.hideoutWatches!.locations.length);
  const moreGroups = [!!cheats, hasStory, hasRepairs, lines.length > 0].filter(Boolean).length;
  const morePicked = ['cheats', 'missedEvents', 'storyFixes', 'heistPrep', 'hideoutWatches'].filter((k) => draft.completion[k] != null).length + (draft.collRepair?.repair.length ?? 0);
  const doneLines = lines.length - open.length;

  // "Max out everything" is on once every part it sets is picked (and every open stunt jump group).
  const maxParts = [...avail.map((p) => p.key), ...(exp ? expAvail.map((p) => p.key) : [])];
  const canMax = maxParts.length > 0 || openStunts.length > 0;
  const maxedOut = canMax && maxParts.every((k) => draft.completion[k] != null) && (!openStunts.length || !!draft.completion.stuntDiscovery);
  // taking it back unpicks what it picked (the parts and the stunt jumps), as Clear picks does, and leaves the rest
  const unMax = () =>
    setDraft((d) => {
      const completion = { ...d.completion };
      for (const k of maxParts) delete completion[k];
      delete completion.stuntDiscovery;
      const stats = Object.fromEntries(Object.entries(d.stats ?? {}).filter(([k]) => !/^(jumps|base|bridges|stunt)/.test(k)));
      return { ...d, completion, stats, statsLabel: undefined };
    });

  /** A line's value in words: "74 of 100", or its percentage when the game counts no total. */
  const amount = (ls: { value: number; of: number | null; percent: number }[]) => {
    if (!ls.length) return undefined;
    if (ls.every((l) => l.of != null)) {
      const v = ls.reduce((a, l) => a + Math.round(l.value), 0);
      const o = ls.reduce((a, l) => a + (l.of ?? 0), 0);
      return `${v.toLocaleString('en-US')} of ${o.toLocaleString('en-US')}`;
    }
    return `${Math.round(ls.reduce((a, l) => a + Math.min(100, l.percent), 0) / ls.length)}%`;
  };
  /** The checklist lines a part fills, now and after the picks (the engine's preview). */
  const partValue = (k: string) => {
    const ls = lines.filter((l) => COVER[l.key]?.part === k && (!COVER[l.key]?.exp || exp));
    const nowText = amount(ls);
    const as = ls.map((l) => after?.lines[l.key]).filter((a): a is After => !!a);
    const afterText = draft.completion[k] != null && ls.length && as.length === ls.length ? amount(as) : undefined;
    return { now: nowText, after: afterText !== nowText ? afterText : undefined, done: ls.length > 0 && ls.every((l) => l.done) };
  };

  return (
    <motion.div variants={stagger(0.06)} initial="initial" animate="enter" className="flex max-w-[880px] flex-col gap-8">
      <motion.section variants={rise} className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <span className="text-[14px] text-muted-foreground">100% completion</span>
          <span className="tabular flex flex-wrap items-baseline gap-x-4 text-[44px] leading-none font-semibold tracking-[-0.035em]">
            <span className={cn('transition-colors duration-300', after?.overall != null ? 'text-muted-foreground' : 'text-foreground')}>{fmt(now)}</span>
            <AnimatePresence initial={false}>
              {after?.overall != null && (
                <motion.span key="after" variants={pop} initial="initial" animate="enter" exit="exit" className="flex items-baseline gap-x-4">
                  <span className="text-[30px] text-faint" aria-hidden="true">
                    →
                  </span>
                  <span className="text-select">{fmt(after.overall)}</span>
                </motion.span>
              )}
            </AnimatePresence>
          </span>
          {lines.length > 0 && (
            <p className="text-[14px] leading-relaxed text-muted-foreground">
              {doneLines} of {lines.length} checklist lines done.{playOnly.length ? ` ${playOnly.length} can only be played in the game.` : ''}
              {anyPicked && (
                <>
                  {' '}
                  <button type="button" onClick={clearAll} className="font-medium text-foreground underline decoration-line-strong underline-offset-4 hover:decoration-foreground">
                    Clear picks
                  </button>
                </>
              )}
            </p>
          )}
        </div>
        <QuickPicks className="sm:grid-cols-1">
          <QuickCard
            icon={Gauge}
            title={exp ? 'Max out everything' : 'Max out everything tested'}
            tag={busy ? <Ring className="size-4 text-select" /> : undefined}
            now={fmt(now)}
            after={after?.overall != null ? fmt(after.overall) : 'Working it out…'}
            note={
              exp
                ? 'Every part below and every stunt jump, plus the experimental counters and collectibles.'
                : 'Every part below that’s been confirmed on a PS5, and every stunt jump. The story itself you play in the game.'
            }
            on={maxedOut}
            onToggle={maxedOut ? unMax : () => void maxAll()}
            disabled={busy || (!canMax && !maxedOut)}
            why="Nothing on the checklist can be completed in this save yet."
          />
        </QuickPicks>
      </motion.section>

      {err && (
        <motion.div variants={rise}>
          <Callout tone="bad" title="Couldn’t work that out">
            {err}
          </Callout>
        </motion.div>
      )}

      <motion.div variants={rise}>
        <Group title="Parts to complete" note="Pick only the parts you want. Each is written the way a save that really finished it looks.">
          {avail.length === 0 && expAvail.length === 0 ? (
            <Unavailable why="Nothing on the checklist can be completed in this save yet." />
          ) : (
            <List>
              {avail.map((p) => {
                const on = !!draft.completion[p.key];
                const v = partValue(p.key);
                return (
                  <ListRow
                    key={p.key}
                    icon={on ? Check : PART_ICON[p.key] ?? ListChecks}
                    title={p.label}
                    note={p.key === 'collectibles' && exp ? 'Every collectible type, including book swaps, magazine styles, cocaine flamingos, WAiNK and underwater scan targets, Kenton’s treasures and the extras.' : p.note}
                    tag={p.key === 'collectibles' && exp ? <ExperimentalTag /> : undefined}
                    now={v.now}
                    after={v.after}
                    picked={on}
                    right={<Toggle on={on} label={p.label} onChange={() => set(p.key, p.label, on ? undefined : p.choice(C, exp))} />}
                  />
                );
              })}
              {exp &&
                expAvail.map((p) => {
                  const on = !!draft.completion[p.key];
                  const v = partValue(p.key);
                  return (
                    <ListRow
                      key={p.key}
                      icon={on ? Check : FlaskConical}
                      title={p.label}
                      tag={<ExperimentalTag />}
                      note={p.note}
                      now={v.now}
                      after={v.after}
                      picked={on}
                      right={<Toggle on={on} label={p.label} onChange={() => set(p.key, `${p.label} (experimental)`, on ? undefined : p.choice)} />}
                    />
                  );
                })}
            </List>
          )}
          {exp && collExp == null && draft.completion.collectibles != null && (
            <Why tone="warn">Collectibles is set to the tested types only. Switch it off and on again to include the experimental types too.</Why>
          )}
        </Group>
      </motion.div>

      {safe && needExp.length > 0 && (
        <motion.div variants={rise}>
          <Callout tone="warn" icon={FlaskConical} title={`${needExp.length} more line${needExp.length === 1 ? '' : 's'} can be filled with Experimental features`}>
            {needExp.map((l) => sentence(l.label)).join(', ')}. Turn on Experimental features at the top: these are written the way the 100% saves hold them, but haven’t been
            confirmed on a PS5 yet. Your original saves stay backed up.
          </Callout>
        </motion.div>
      )}

      <motion.div variants={rise}>
        <MoreOptions id="completion" count={moreGroups} picked={morePicked}>
          <div className="flex flex-col gap-10">
            {cheats && (
              <Group title="Cheats" note="Unlocks them the way the game does when you meet each condition. Using a cheat turns off trophies and saving for that session.">
                <List>
                  <ListRow
                    icon={draft.completion.cheats ? Check : Trophy}
                    title={`Unlock all ${cheats.cheats.length} cheats`}
                    note={
                      cheatsUnlocked >= cheats.cheats.length ? 'Every cheat is already unlocked in this save.' : 'In the game: phone up, then hold L1 + R1 and enter the D-pad code.'
                    }
                    now={`${cheatsUnlocked} of ${cheats.cheats.length} unlocked`}
                    after={draft.completion.cheats ? `${cheats.cheats.length} of ${cheats.cheats.length}` : undefined}
                    picked={!!draft.completion.cheats}
                    right={
                      <Toggle
                        on={!!draft.completion.cheats}
                        disabled={cheatsUnlocked >= cheats.cheats.length}
                        label="Unlock all cheats"
                        onChange={() => set('cheats', 'Unlock all cheats', draft.completion.cheats ? undefined : { cheats: 'all', story_flag: !cheats.storyFlag?.set })}
                      />
                    }
                  />
                </List>
              </Group>
            )}

            <CompletionStory data={C as StoryParts} picks={draft.completion} set={set} safe={safe} />

            <CompletionRepairs data={C as RepairData} draft={draft} setDraft={setDraft} safe={safe} />

            {lines.length > 0 && (
              <Group
                title="The game’s 100% checklist"
                count={`${doneLines} of ${lines.length} done`}
                note={`Every line as the save has it now, and where your picks take it.${playOnly.length ? ` ${playOnly.length} can only be played in the game.` : ''}`}
              >
                <List>
                  {lines.map((l) => {
                    const a = after?.lines[l.key];
                    const cov = covered(l.key);
                    const c = COVER[l.key];
                    const status = l.done
                      ? { tone: 'ok' as const, text: 'Done' }
                      : cov
                        ? { tone: 'select' as const, text: 'Will be completed' }
                        : !c
                          ? { tone: 'neutral' as const, text: 'Play it', why: PLAY_WHY[l.key] ?? 'Only playing it in the game fills this line.' }
                          : c.exp && safe
                            ? { tone: 'warn' as const, text: 'Experimental', why: 'Turn on Experimental features at the top to fill this line.' }
                            : { tone: 'neutral' as const, text: 'Not picked' };
                    const nowText = amount([l]);
                    const afterText = a && cov && a.value !== l.value ? amount([a]) : undefined;
                    return (
                      <ListRow
                        key={l.key}
                        title={sentence(l.label)}
                        now={nowText}
                        after={afterText}
                        picked={cov && !l.done}
                        right={
                          <Explain why={'why' in status ? status.why : undefined} className="rounded-md">
                            <Tag tone={status.tone}>{status.text}</Tag>
                          </Explain>
                        }
                      />
                    );
                  })}
                </List>
              </Group>
            )}
          </div>
        </MoreOptions>
      </motion.div>
    </motion.div>
  );
}

/** Each part's mark in the list. */
const PART_ICON: Record<string, LucideIcon> = {
  robberies: Landmark,
  activities2: Flag,
  fencing: Gem,
  collectibles: Sparkles,
  compendium: PawPrint,
  discovery: MapIcon,
  challenges: Target,
  gyms: Dumbbell,
  activities: Flower2,
  hoops: CircleDot,
  vehicles: Car,
};
