import { Info, Trophy as TrophyIcon } from 'lucide-react';
import { useState } from 'react';
import { Button, Spinner, Tag } from '../../components/ui';
import { cn } from '../../lib/cn';
import type { Draft, LevelKey } from '../../lib/draft';
import { useLoad } from '../../lib/engine';
import { api, errorText, q } from '../../lib/sg';
import { PARTS, type Comp } from './Completion';
import { Loading, PickRow, Section, Unavailable, type TabProps } from './common';

type Trophy = {
  id: string;
  name: string;
  grade: 'platinum' | 'gold' | 'silver' | 'bronze';
  hidden: boolean;
  req: string;
  settable: boolean;
  plan: { lines: string[]; stunts: boolean; fog: boolean; levels: Record<string, Record<string, number>> | null } | null;
  reason: string | null;
  state: 'done' | 'partial' | 'none' | 'unknown' | null;
  detail: { value: number; of: number; unit: string } | null;
  tested: boolean;
};
type TrophyData = {
  trophies: Trophy[];
  summary: { total: number; settable: number; settableDone: number };
  awards: { done: number; of: number; problem?: string | null } | null;
};

const GRADE: Record<Trophy['grade'], [string, string]> = {
  platinum: ['Platinum', '#dbe4f1'],
  gold: ['Gold', '#fbd26b'],
  silver: ['Silver', '#cbd0d8'],
  bronze: ['Bronze', '#cd8e63'],
};

/** Why a trophy can't be set from the save, and what to do instead (trophydata.REASONS). */
const REASON: Record<string, string> = {
  story: 'Story, character and stranger missions: play them. Their progress is spread across many values a save editor can’t safely set.',
  hundred: 'A true 100%: it needs every checklist line, including the story. Complete what you can here, then finish the story missions in the game.',
  oneoff: 'A one-off moment or a particular way of playing. The save keeps no value for it, so do it in the game.',
  money: 'Spend or buy it in the game. Money you add here counts when you spend it.',
  waink: 'The save doesn’t record which WAiNK spots you scanned, so scan them in the game.',
  gangs: 'Gang clears are written in several places and hand out rewards, so clear them in the game.',
  mirror: 'Tied to the Criminal Profile, which is never edited.',
  platinum: 'The PS5 awards the Platinum by itself once you have every other trophy.',
};

/**
 * Trophies: PSN trophies live on the console and your account, not in the save, so no save editor can unlock them.
 * What the engine can do is set the save progress behind some of them; the game then awards those when it next
 * checks. Everything here goes through the Completion picks, stunt edits, the map and levels the other tabs use.
 */
export function Trophies({ slot, draft, setDraft, safe }: TabProps) {
  const T = useLoad<TrophyData>('/api/trophies' + q(slot.file));
  const C = useLoad<Comp>('/api/completion' + q(slot.file));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (T.loading || C.loading) return <Loading />;
  if (T.error || !T.data) return <Unavailable why={T.error} />;
  const list = T.data.trophies;
  const settable = list.filter((t) => t.settable);
  const open = settable.filter((t) => t.state !== 'done');
  const notSettable = list.filter((t) => !t.settable);
  const doneNow = list.filter((t) => t.state === 'done').length;

  /** Every pick the settable trophies need: completion parts, all stunts, the full map, strength at the top. */
  const setAll = async () => {
    setErr(null);
    setBusy(true);
    try {
      const comp = C.data;
      const groups = ((comp?.stunts?.groups ?? []) as { id: string; done: number; count: number }[]).filter((g) => g.done < g.count).map((g) => g.id);
      const stunt = groups.length ? await api<{ edits: Record<string, unknown>[] }>('/api/stunt-edits', { file: slot.file, groups }) : { edits: [] };
      const levels: Record<string, Partial<Record<LevelKey, number>>> = {};
      for (const t of open) if (t.plan?.levels) for (const [w, lv] of Object.entries(t.plan.levels)) levels[w] = { ...levels[w], ...(lv as Record<LevelKey, number>) };
      setDraft((d): Draft => {
        const completion = { ...d.completion };
        const completionLabels = { ...d.completionLabels };
        if (comp)
          for (const p of PARTS) {
            if (completion[p.key] || !comp[p.key] || comp[p.key].problem) continue;
            const choice = p.choice(comp);
            if (choice != null) {
              completion[p.key] = choice;
              completionLabels[p.key] = p.label;
            }
          }
        if (groups.length) completion.stuntDiscovery = groups;
        const stats = { ...(d.stats ?? {}) };
        for (const e of stunt.edits) stats[`${e.group}:${e.row}`] = e as never;
        const world = { ...d.world };
        if (open.some((t) => t.plan?.fog)) world.fog = 'known';
        if (Object.keys(levels).length) world.levels = { ...world.levels, ...levels };
        return { ...d, completion, completionLabels, stats, statsLabel: groups.length ? 'All stunt jumps' : d.statsLabel, world };
      });
    } catch (e: any) {
      setErr(errorText(e?.code, e?.detail));
    }
    setBusy(false);
  };

  const A = T.data.awards;
  const awardsOn = !!draft.completion.awards;

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-wrap items-end gap-10">
        <div className="flex flex-col gap-1">
          <span className="text-[13px] text-muted-foreground">Trophy progress done in this save</span>
          <span className="tabular font-heading text-[40px] leading-none font-semibold tracking-[-0.03em]">
            {doneNow} <span className="text-[22px] text-muted-foreground">of {list.length}</span>
          </span>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-[13px] text-muted-foreground">Can be set here</span>
          <span className="tabular font-heading text-[40px] leading-none font-semibold tracking-[-0.03em] text-primary">{settable.length}</span>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {[
          ['Not the trophy itself', 'Trophies are kept on your PS5 and PSN, not in the save. This sets the save progress behind them; the game awards them the next time it checks (usually when you play the related activity).'],
          ['Cheats switch trophies off', 'Using a cheat in the game turns trophies off for that session. Load the save without using cheats to earn them.'],
          ['Trophy sites can flag it', 'Sites like PSNProfiles may flag trophy lists earned with a save editor.'],
        ].map(([h, p]) => (
          <div key={h} className="flex gap-3 rounded-xl border border-line bg-white/[0.03] p-4">
            <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <span className="flex flex-col gap-1">
              <span className="text-[14px] font-medium">{h}</span>
              <span className="text-[13px] leading-relaxed text-muted-foreground">{p}</span>
            </span>
          </div>
        ))}
      </div>

      <Section
        title="Trophies you can set here"
        note="One button sets the progress for all of them: the 100% checklist parts, every stunt jump, the whole map, and strength at the top level."
        action={
          open.length > 0 ? (
            <Button onClick={() => void setAll()} disabled={busy}>
              {busy ? <Spinner className="size-4" /> : <TrophyIcon className="size-4" />}
              Set progress for {open.length} trophies
            </Button>
          ) : (
            <Tag tone="ok">All done</Tag>
          )
        }
      >
        {err && <p className="rounded-xl bg-bad-soft px-4 py-3 text-[14px] text-bad">{err}</p>}
        <ul className="grid gap-2 md:grid-cols-2">
          {settable.map((t) => (
            <TrophyRow key={t.id} t={t} />
          ))}
        </ul>
      </Section>

      {A && !A.problem && A.of > 0 && (
        <Section title="Profile awards" note="">
          <PickRow
            title={`Mark all ${A.of} profile awards done`}
            tag={<Tag tone="warn">Experimental</Tag>}
            note={`Your save holds ${A.of} profile-wide awards (one per trophy except the Platinum); ${A.done} are done. A 100% save has all of them. Whether the game then awards the trophies hasn’t been tested.`}
            on={awardsOn}
            disabled={A.done >= A.of || safe}
            onToggle={() =>
              setDraft((d) => {
                const completion = { ...d.completion };
                const completionLabels = { ...d.completionLabels };
                if (completion.awards) delete completion.awards;
                else {
                  completion.awards = { awards: 'all' };
                  completionLabels.awards = 'All profile awards';
                }
                return { ...d, completion, completionLabels };
              })
            }
          />
          {safe && A.done < A.of && <p className="text-[13px] text-muted-foreground">Turn on Experimental features at the top to use this.</p>}
        </Section>
      )}

      <Section title="Play these in the game" note="These can’t be set from a save. Here’s why, and what to do.">
        <div className="flex flex-col gap-5">
          {Object.keys(REASON).map((kind) => {
            const rows = notSettable.filter((t) => t.reason === kind);
            if (!rows.length) return null;
            return (
              <div key={kind} className="flex flex-col gap-2">
                <p className="text-[13px] leading-relaxed text-muted-foreground">{REASON[kind]}</p>
                <ul className="grid gap-2 md:grid-cols-2">
                  {rows.map((t) => (
                    <TrophyRow key={t.id} t={t} />
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </Section>
    </div>
  );
}

function TrophyRow({ t }: { t: Trophy }) {
  const [label, color] = GRADE[t.grade];
  const pct = t.detail && t.detail.of ? Math.min(100, Math.round((t.detail.value / t.detail.of) * 100)) : t.state === 'done' ? 100 : 0;
  return (
    <li className={cn('flex flex-col gap-2 rounded-xl border px-4 py-3', t.state === 'done' ? 'border-ok/30 bg-ok-soft/40' : 'border-line bg-white/[0.03]')}>
      <span className="flex items-center gap-2">
        <span className="size-2.5 shrink-0 rounded-full" style={{ background: color }} aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{t.name}</span>
        <span className="text-[11.5px] text-muted-foreground">{label}</span>
        {t.hidden && <Tag>Hidden</Tag>}
        {t.state === 'done' && <Tag tone="ok">Done in save</Tag>}
      </span>
      <span className="text-[12.5px] leading-relaxed text-muted-foreground">{t.req}</span>
      {t.settable && t.state !== 'done' && (
        <span className="flex items-center gap-2">
          <span className="h-1 flex-1 overflow-hidden rounded-full bg-white/[0.07]">
            <span className="block h-full rounded-full bg-primary/80" style={{ width: `${pct}%` }} />
          </span>
          {t.detail && (
            <span className="tabular text-[11.5px] text-muted-foreground">
              {Math.round(t.detail.value)} / {t.detail.of}
            </span>
          )}
          {!t.tested && <Tag tone="warn">Not tested</Tag>}
        </span>
      )}
    </li>
  );
}
