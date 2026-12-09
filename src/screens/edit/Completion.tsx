import { FlaskConical, Gauge } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button, Spinner, Tag } from '../../components/ui';
import { cn } from '../../lib/cn';
import type { Draft } from '../../lib/draft';
import { useLoad } from '../../lib/engine';
import { CompletionStory, type StoryParts } from './CompletionStory';
import { CompletionRepairs, type RepairData } from './CompletionRepairs';
import { api, errorText, q } from '../../lib/sg';
import { Explain, Loading, PickRow, Section, Unavailable, Why, type TabProps } from './common';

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

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="flex flex-wrap items-end gap-10">
          <div className="flex flex-col gap-1">
            <span className="text-[13px] text-muted-foreground">100% completion now</span>
            <span className="tabular font-heading text-[40px] leading-none font-semibold tracking-[-0.03em]">{fmt(now)}</span>
          </div>
          {after?.overall != null && (
            <div className="flex flex-col gap-1">
              <span className="text-[13px] text-muted-foreground">After your picks</span>
              <span className="tabular font-heading text-[40px] leading-none font-semibold tracking-[-0.03em] text-ok">{fmt(after.overall)}</span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          {anyPicked && (
            <Button variant="ghost" size="sm" onClick={clearAll}>
              Clear picks
            </Button>
          )}
          <Button onClick={() => void maxAll()} disabled={busy}>
            {busy ? <Spinner className="size-4" /> : <Gauge className="size-4" />}
            {exp ? 'Max out everything' : 'Max out everything tested'}
          </Button>
        </div>
      </div>
      {err && <p className="rounded-xl bg-bad-soft px-4 py-3 text-[14px] text-bad">{err}</p>}

      {safe && needExp.length > 0 && (
        <div className="flex gap-3 rounded-xl border border-warn/30 bg-warn-soft/40 p-4">
          <FlaskConical className="mt-0.5 size-4 shrink-0 text-warn" />
          <span className="flex flex-col gap-1 text-[13.5px] leading-relaxed">
            <span className="font-medium">
              {needExp.length} more line{needExp.length === 1 ? '' : 's'} can be filled with Experimental features
            </span>
            <span className="text-muted-foreground">
              {needExp.map((l) => sentence(l.label)).join(', ')}. Turn on Experimental features at the top: these are written the way the 100%
              saves hold them, but haven’t been confirmed on a PS5 yet. Your original saves stay backed up.
            </span>
          </span>
        </div>
      )}

      <Section title="Parts to complete" note="Each part is written the way a save that really finished it looks.">
        {avail.length === 0 && expAvail.length === 0 ? (
          <Unavailable why="Nothing on the checklist can be completed in this save yet." />
        ) : (
          <div className="flex flex-col">
            {avail.map((p) => (
              <PickRow
                key={p.key}
                title={p.label}
                note={p.key === 'collectibles' && exp ? 'Every collectible type, including book swaps, magazine styles, cocaine flamingos, WAiNK and underwater scan targets, Kenton’s treasures and the extras.' : p.note}
                tag={p.key === 'collectibles' && exp ? <Tag tone="warn">Experimental</Tag> : undefined}
                on={!!draft.completion[p.key]}
                onToggle={() => set(p.key, p.label, draft.completion[p.key] ? undefined : p.choice(C, exp))}
              />
            ))}
            {exp &&
              expAvail.map((p) => (
                <PickRow
                  key={p.key}
                  title={p.label}
                  tag={<Tag tone="warn">Experimental</Tag>}
                  note={p.note}
                  on={!!draft.completion[p.key]}
                  onToggle={() => set(p.key, `${p.label} (experimental)`, draft.completion[p.key] ? undefined : p.choice)}
                />
              ))}
            {exp && collExp == null && draft.completion.collectibles != null && (
              <Why tone="warn">Collectibles is set to the tested types only. Switch it off and on again to include the experimental types too.</Why>
            )}
          </div>
        )}
      </Section>

      {cheats && (
        <Section title="Cheats" note="Unlocks them the way the game does when you meet each condition. Using a cheat turns off trophies and saving for that session.">
          <PickRow
            title={`Unlock all ${cheats.cheats.length} cheats`}
            tag={cheatsUnlocked > 0 ? <Tag>{cheatsUnlocked} unlocked now</Tag> : undefined}
            note="Phone up, then hold L1 + R1 and enter the D-pad code."
            on={!!draft.completion.cheats}
            disabled={cheatsUnlocked >= cheats.cheats.length}
            why="Every cheat is already unlocked in this save."
            onToggle={() => set('cheats', 'Unlock all cheats', draft.completion.cheats ? undefined : { cheats: 'all', story_flag: !cheats.storyFlag?.set })}
          />
        </Section>
      )}

      <CompletionStory data={C as StoryParts} picks={draft.completion} set={set} safe={safe} />

      <CompletionRepairs data={C as RepairData} draft={draft} setDraft={setDraft} safe={safe} />

      {lines.length > 0 && (
        <Section
          title="The game’s 100% checklist"
          note={`${lines.length - open.length} of ${lines.length} lines done.${playOnly.length ? ` ${playOnly.length} can only be played.` : ''} The bars show the save now; a green tick shows where your picks take it.`}
        >
          <ul className="grid gap-x-10 gap-y-4 sm:grid-cols-2">
            {lines.map((l) => {
              const a = after?.lines[l.key];
              const cov = covered(l.key);
              const c = COVER[l.key];
              const status = l.done
                ? null
                : cov
                  ? { tone: 'ok' as const, text: 'Will be completed' }
                  : !c
                    ? { tone: 'neutral' as const, text: 'Play it', why: PLAY_WHY[l.key] ?? 'Only playing it in the game fills this line.' }
                    : c.exp && safe
                      ? { tone: 'warn' as const, text: 'Experimental', why: 'Turn on Experimental features at the top to fill this line.' }
                      : { tone: 'neutral' as const, text: 'Not picked' };
              const shownPct = Math.min(100, a && cov ? a.percent : l.percent);
              return (
                <li key={l.key} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-3 text-[14px]">
                    <span className="min-w-0 truncate">{sentence(l.label)}</span>
                    <span className="flex shrink-0 items-center gap-2">
                      {status && (
                        <Explain why={status.why}>
                          <Tag tone={status.tone}>{status.text}</Tag>
                        </Explain>
                      )}
                      <span className="tabular font-mono text-[12px] text-muted-foreground">
                        {l.of != null ? `${l.value} / ${l.of}` : `${Math.round(l.percent)}%`}
                        {a && cov && a.value !== l.value && <span className="text-ok"> → {a.of != null ? a.value : `${Math.round(a.percent)}%`}</span>}
                      </span>
                    </span>
                  </div>
                  <div className="relative h-1 overflow-hidden rounded-full bg-subtle">
                    {cov && <div className="absolute inset-y-0 left-0 bg-ok/35" style={{ width: `${shownPct}%` }} />}
                    <div className={cn('absolute inset-y-0 left-0', l.done ? 'bg-ok' : 'bg-ink/60')} style={{ width: `${Math.min(100, l.percent)}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Section>
      )}
    </div>
  );
}
