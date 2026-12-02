import { useEffect, useMemo, useState } from 'react';
import { Button, Tag } from '../../components/ui';
import { api, q } from '../../lib/sg';
import { useLoad } from '../../lib/engine';
import { Loading, PickRow, Section, Unavailable, type TabProps } from './common';

type Line = { key: string; label: string; value: number; of: number; percent: number; done: boolean };
export type Comp = Record<string, any> & {
  checklist: { lines: Line[]; overall: unknown } | null;
  cheats: { cheats: { id: string; name: string | null; unlocked: boolean }[]; unlocked?: number; storyFlag?: { set: boolean } | null; problem?: string } | null;
};

const pct = (o: unknown): number | null => (typeof o === 'number' ? o : o && typeof o === 'object' ? ((o as any).percent ?? (o as any).value ?? null) : null);
const fmt = (n: number | null) => (n == null ? '—' : `${Math.round(n * 10) / 10}%`);

/** Collectible types the engine has confirmed on a PS5, and the ones it writes only when asked to (collectibles2.py). */
const PROVEN_COLL = ['magazines', 'cards', 'watches'];
const EXPERIMENTAL_COLL = ['bookswaps', 'magazinestyles', 'flamingos', 'scantargets', 'unidentified', 'extras'];

const keysOf = (x: any): string[] => (Array.isArray(x) ? x.map((y) => (typeof y === 'string' ? y : y?.key)).filter(Boolean) : x && typeof x === 'object' ? Object.keys(x) : []);

/** Each part of the 100% checklist the engine can complete, and the choice it takes (docs/API.md, Completion). */
export const PARTS: { key: string; label: string; note: string; choice: (C: Comp) => unknown | null }[] = [
  { key: 'robberies', label: 'Robberies', note: 'Bank jobs, payday loans, smash and grabs, stick ups and vaults.', choice: () => ({ lines: 'all', vaults: 'likely' }) },
  {
    key: 'activities2',
    label: 'Shooting ranges and race challenges',
    note: 'Gold everywhere it’s been confirmed on a PS5, the counter elsewhere.',
    choice: (C) => {
      const lines = (C.activities2?.lines ?? []).filter((l: any) => l.key !== 'bret' && l.key !== 'vc');
      if (!lines.length) return null;
      return { lines: lines.map((l: any) => l.key), level: Object.fromEntries(lines.map((l: any) => [l.key, l.confidence === 'verified' ? 'full' : 'counter'])), unverified_ok: false };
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
    note: 'Magazines, collectible cards and watches: the sets confirmed on a PS5. Other collectible types aren’t offered yet.',
    // Only the engine's proven categories (collectibles2.WRITABLE). Aliases such as "underwater", "waink" or
    // "playlists" pull in experimental types, and the engine then refuses the whole save (save_unproven_format).
    choice: (C) => {
      const have = new Set(keysOf(C.collectibles?.categories));
      const cats = ['magazines', 'cards', 'watches'].filter((k) => have.size === 0 || have.has(k));
      return cats.length ? { categories: cats, card_items: 'skip', watch_items: 'skip' } : null;
    },
  },
  { key: 'discovery', label: 'Map discovery', note: 'Every place the checklist counts as discovered.', choice: () => ({ categories: 'all' }) },
  { key: 'challenges', label: 'Combat challenges', note: 'Every challenge category.', choice: () => ({ categories: 'all' }) },
  { key: 'gyms', label: 'Gyms', note: 'Every gym session.', choice: () => ({ gyms: 'all' }) },
  { key: 'activities', label: 'Activities', note: 'Every activity spot.', choice: () => ({ spots: 'all', character: 'lucia' }) },
  { key: 'hoops', label: 'Hoops', note: 'Every hoop scored.', choice: () => ({ hoops: 'all', scored: true, county_counters: 'update' }) },
  { key: 'vehicles', label: 'Vehicle compendium', note: 'The vehicle pages of the compendium.', choice: () => ({ count: 'min' }) },
];

export function Completion({ slot, draft, setDraft, safe }: TabProps) {
  const { data: C, error, loading } = useLoad<Comp>('/api/completion' + q(slot.file));
  const [after, setAfter] = useState<number | null>(null);

  const picks = useMemo(() => Object.fromEntries(Object.entries(draft.completion).filter(([k]) => k !== 'cheats')), [draft.completion]);
  const key = JSON.stringify(picks);
  useEffect(() => {
    if (!Object.keys(picks).length) return setAfter(null);
    let live = true;
    const t = setTimeout(() => {
      api('/api/preview', { file: slot.file, completion: picks })
        .then((r: any) => live && setAfter(r?.ok ? pct(r.overall) : null))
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
  const avail = PARTS.filter((p) => C[p.key] && !C[p.key].problem && p.choice(C) != null);
  const set = (k: string, label: string, v: unknown | undefined) =>
    setDraft((d) => {
      const completion = { ...d.completion };
      const completionLabels = { ...d.completionLabels };
      if (v === undefined) delete completion[k];
      else {
        completion[k] = v;
        completionLabels[k] = label;
      }
      return { ...d, completion, completionLabels };
    });
  const allOn = avail.every((p) => draft.completion[p.key]);
  const cheats = C.cheats && !C.cheats.problem ? C.cheats : null;
  const cheatsUnlocked = cheats ? (cheats.unlocked ?? cheats.cheats.filter((c) => c.unlocked).length) : 0;

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-wrap items-end gap-10">
        <div className="flex flex-col gap-1">
          <span className="text-[13px] text-muted-foreground">100% completion now</span>
          <span className="tabular text-[40px] leading-none font-semibold tracking-[-0.03em]">{fmt(now)}</span>
        </div>
        {after != null && (
          <div className="flex flex-col gap-1">
            <span className="text-[13px] text-muted-foreground">After your picks</span>
            <span className="tabular text-[40px] leading-none font-semibold tracking-[-0.03em] text-ok">{fmt(after)}</span>
          </div>
        )}
      </div>

      <Section
        title="Complete checklist parts"
        note="Each part is written the way a save that really finished it looks. Story missions can't be completed this way."
        action={
          avail.length > 0 ? (
            <Button variant="secondary" size="sm" onClick={() => avail.forEach((p) => set(p.key, p.label, allOn ? undefined : p.choice(C)))}>
              {allOn ? 'Clear all' : 'Pick all'}
            </Button>
          ) : undefined
        }
      >
        {avail.length === 0 ? (
          <Unavailable why="Nothing on the checklist can be completed in this save yet." />
        ) : (
          <div className="flex flex-col">
            {avail.map((p) => (
              <PickRow
                key={p.key}
                title={p.label}
                note={p.note}
                on={!!draft.completion[p.key]}
                onToggle={() => set(p.key, p.label, draft.completion[p.key] ? undefined : p.choice(C))}
              />
            ))}
            {!safe && C.collectibles && !C.collectibles.problem && (
              <PickRow
                title="All collectibles"
                tag={<Tag tone="warn">Experimental</Tag>}
                note="Also book swaps, magazine styles, flamingos, underwater and WAiNK scan targets, and the unnamed extras. The engine writes these the way finished saves hold them, but it hasn't been confirmed on a PS5. Replaces the Collectibles pick above."
                on={(draft.completion.collectibles as { experimental?: unknown } | undefined)?.experimental != null}
                onToggle={() => {
                  const on = (draft.completion.collectibles as { experimental?: unknown } | undefined)?.experimental != null;
                  set(
                    'collectibles',
                    'All collectibles (experimental)',
                    on ? undefined : { categories: [...PROVEN_COLL, ...EXPERIMENTAL_COLL], experimental: EXPERIMENTAL_COLL, card_items: 'skip', watch_items: 'skip' },
                  );
                }}
              />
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
            onToggle={() => set('cheats', 'Unlock all cheats', draft.completion.cheats ? undefined : { cheats: 'all', story_flag: !cheats.storyFlag?.set })}
          />
        </Section>
      )}

      {C.checklist && (
        <Section title="The game's checklist">
          <ul className="grid gap-x-10 gap-y-4 sm:grid-cols-2">
            {C.checklist.lines.map((l) => (
              <li key={l.key} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-3 text-[14px]">
                  <span className="truncate">{l.label}</span>
                  <span className="tabular font-mono text-[12px] text-muted-foreground">
                    {l.value} / {l.of}
                  </span>
                </div>
                <div className="h-1 overflow-hidden rounded-full bg-subtle">
                  <div className={l.done ? 'h-full bg-ok' : 'h-full bg-ink/60'} style={{ width: `${Math.min(100, l.percent)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
