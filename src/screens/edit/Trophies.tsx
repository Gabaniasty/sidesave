import { Check, Info, Trophy as TrophyIcon } from 'lucide-react';
import { useState } from 'react';
import { Button, Spinner, Tag } from '../../components/ui';
import { cn } from '../../lib/cn';
import type { Draft, LevelKey, StatEdit, Who } from '../../lib/draft';
import { useLoad } from '../../lib/engine';
import { api, errorText, q } from '../../lib/sg';
import { COVER, EXP_CHOICE, EXP_LABEL, PARTS, type Comp } from './Completion';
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
 * checks. Each trophy's plan (trophydata.plan_for) names checklist lines, all stunt jumps, the map or a level; they go
 * through the same Completion, stunt, map and level picks the other tabs use, as the Save Garage page does.
 */
export function Trophies({ slot, draft, setDraft, safe }: TabProps) {
  const T = useLoad<TrophyData>('/api/trophies' + q(slot.file));
  const C = useLoad<Comp>('/api/completion' + q(slot.file));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(0);

  if (T.loading || C.loading) return <Loading />;
  if (T.error || !T.data) return <Unavailable why={T.error} />;
  const list = T.data.trophies;
  const settable = list.filter((t) => t.settable);
  const open = settable.filter((t) => t.state !== 'done');
  const notSettable = list.filter((t) => !t.settable);
  const doneNow = list.filter((t) => t.state === 'done').length;
  const comp = C.data;

  /** The Completion parts a trophy's checklist lines are completed by (COVER), stunts apart. */
  const partsOf = (t: Trophy) => [...new Set((t.plan?.lines ?? []).map((k) => COVER[k]?.part).filter((p): p is string => !!p && p !== 'stunts'))];
  const needsExp = (t: Trophy) => (t.plan?.lines ?? []).some((k) => COVER[k]?.exp);
  const openStunts = () => ((comp?.stunts?.groups ?? []) as { id: string; done: number; count: number }[]).filter((g) => g.done < g.count).map((g) => g.id);
  const choiceOf = (k: string) => {
    if (!comp) return null;
    const part = PARTS.find((x) => x.key === k);
    return part ? part.choice(comp, !safe) : (EXP_CHOICE[k] ?? null);
  };

  /** Whether the parts of the save a trophy's pick goes through could be read (and Experimental is on when it needs it). */
  const ready = (t: Trophy) => {
    const p = t.plan;
    if (!p) return false;
    if (p.fog || p.levels) return true;
    if (!comp || (needsExp(t) && safe)) return false;
    if (p.stunts) return !!comp.stunts && openStunts().length > 0;
    const parts = partsOf(t);
    return parts.length > 0 && parts.every((k) => comp[k] && !comp[k].problem && choiceOf(k) != null);
  };
  /** Whether a trophy's progress is already picked, here or in the Completion and Character tabs. */
  const picked = (t: Trophy) => {
    const p = t.plan;
    if (!p) return false;
    if (p.fog) return !!draft.world.fog;
    if (p.levels) return Object.entries(p.levels).every(([w, a]) => Object.entries(a).every(([k, v]) => draft.world.levels?.[w as Who]?.[k as LevelKey] === v));
    if (p.stunts) return !!draft.completion.stuntDiscovery;
    const parts = partsOf(t);
    return parts.length > 0 && parts.every((k) => k in draft.completion);
  };

  /** Set (or take back) the picks behind some trophies, in the same draft the Completion and Character tabs use. */
  const apply = async (ts: Trophy[], on: boolean) => {
    setErr(null);
    setBusy(true);
    try {
      const stunts = ts.some((t) => t.plan?.stunts);
      const groups = on && stunts ? openStunts() : [];
      const edits = groups.length ? (await api<{ edits: StatEdit[] }>('/api/stunt-edits', { file: slot.file, groups })).edits : [];
      setDraft((d): Draft => {
        const completion = { ...d.completion };
        const completionLabels = { ...d.completionLabels };
        const levels: NonNullable<Draft['world']['levels']> = { ...d.world.levels };
        const world: Draft['world'] = { ...d.world };
        let { stats, statsLabel } = d;
        for (const t of ts) {
          const p = t.plan!;
          for (const k of partsOf(t)) {
            if (!on) {
              delete completion[k];
              continue;
            }
            if (k in completion) continue;
            const choice = choiceOf(k);
            if (choice == null) continue;
            completion[k] = choice;
            completionLabels[k] = PARTS.find((x) => x.key === k)?.label ?? EXP_LABEL[k] ?? k;
          }
          if (p.fog) {
            if (on) world.fog = 'known';
            else delete world.fog;
          }
          if (p.levels)
            for (const [w, a] of Object.entries(p.levels)) {
              const cur = { ...levels[w as Who] };
              for (const [k, v] of Object.entries(a)) {
                if (on) cur[k as LevelKey] = v;
                else delete cur[k as LevelKey];
              }
              if (Object.keys(cur).length) levels[w as Who] = cur;
              else delete levels[w as Who];
            }
        }
        if (Object.keys(levels).length) world.levels = levels;
        else delete world.levels;
        if (stunts && on && groups.length) {
          completion.stuntDiscovery = groups;
          stats = { ...(stats ?? {}) };
          for (const e of edits) stats[`${e.group}:${e.row}`] = e;
          statsLabel = 'All stunt jumps';
        } else if (stunts && !on) {
          delete completion.stuntDiscovery;
          stats = undefined;
          statsLabel = undefined;
        }
        return { ...d, completion, completionLabels, world, stats, statsLabel };
      });
      setDone(on ? ts.length : 0);
    } catch (e: any) {
      setErr(errorText(e?.code, e?.detail));
    }
    setBusy(false);
  };

  const todo = open.filter((t) => ready(t) && !picked(t));
  const pickedCount = open.filter((t) => picked(t)).length;
  const expOnly = safe ? open.filter((t) => needsExp(t) && !picked(t)) : [];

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
        {pickedCount > 0 && (
          <div className="flex flex-col gap-1">
            <span className="text-[13px] text-muted-foreground">Marked, waiting for Save</span>
            <span className="tabular font-heading text-[40px] leading-none font-semibold tracking-[-0.03em] text-ok">{pickedCount}</span>
          </div>
        )}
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
        note="Setting one puts its progress at the game’s own total in your save: the checklist lines behind it, every stunt jump, the whole map, or the top level. The game decides the trophy when you next play."
        action={
          open.length === 0 ? (
            <Tag tone="ok">All done</Tag>
          ) : todo.length > 0 ? (
            <Button onClick={() => void apply(todo, true)} disabled={busy}>
              {busy ? <Spinner className="size-4" /> : <TrophyIcon className="size-4" />}
              Set progress for {todo.length} {todo.length === 1 ? 'trophy' : 'trophies'}
            </Button>
          ) : pickedCount > 0 ? (
            <Tag tone="ok">All {pickedCount} marked. Press Save</Tag>
          ) : (
            <Tag>Nothing left to set</Tag>
          )
        }
      >
        {err && <p className="rounded-xl bg-bad-soft px-4 py-3 text-[14px] text-bad">{err}</p>}
        {done > 0 && !err && (
          <p className="flex items-center gap-2 rounded-xl bg-ok-soft px-4 py-3 text-[14px] text-ok">
            <Check className="size-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            Marked {done} {done === 1 ? 'trophy' : 'trophies'}. The picks are under Changes; press Save to write them into your spare save.
          </p>
        )}
        {expOnly.length > 0 && (
          <p className="text-[13px] leading-relaxed text-muted-foreground">
            {expOnly.length} more ({expOnly.map((t) => t.name).join(', ')}) need Experimental features. Turn it on at the top to set {expOnly.length === 1 ? 'it' : 'them'}.
          </p>
        )}
        <ul className="grid gap-2 md:grid-cols-2">
          {settable.map((t) => (
            <TrophyRow
              key={t.id}
              t={t}
              picked={picked(t)}
              ready={ready(t)}
              why={needsExp(t) && safe ? 'Needs Experimental features' : 'This part of the save can’t be read'}
              busy={busy}
              onToggle={() => void apply([t], !picked(t))}
            />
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

function TrophyRow({
  t,
  picked,
  ready,
  why,
  busy,
  onToggle,
}: {
  t: Trophy;
  picked?: boolean;
  ready?: boolean;
  why?: string;
  busy?: boolean;
  onToggle?: () => void;
}) {
  const [label, color] = GRADE[t.grade];
  const now = t.detail && t.detail.of ? Math.min(100, Math.round((t.detail.value / t.detail.of) * 100)) : t.state === 'done' ? 100 : 0;
  const pct = picked ? 100 : now;
  return (
    <li
      className={cn(
        'flex flex-col gap-2 rounded-xl border px-4 py-3',
        t.state === 'done' ? 'border-ok/30 bg-ok-soft/40' : picked ? 'border-primary/50 bg-select-soft' : 'border-line bg-white/[0.03]',
      )}
    >
      <span className="flex items-center gap-2">
        <span className="size-2.5 shrink-0 rounded-full" style={{ background: color }} aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{t.name}</span>
        <span className="text-[11.5px] text-muted-foreground">{label}</span>
        {t.hidden && <Tag>Hidden</Tag>}
        {t.state === 'done' && <Tag tone="ok">Done in save</Tag>}
        {t.state !== 'done' && picked && <Tag tone="ok">Marked</Tag>}
      </span>
      <span className="text-[12.5px] leading-relaxed text-muted-foreground">{t.req}</span>
      {t.settable && t.state !== 'done' && (
        <span className="flex items-center gap-2">
          <span className="h-1 flex-1 overflow-hidden rounded-full bg-white/[0.07]">
            <span className={cn('block h-full rounded-full transition-[width]', picked ? 'bg-ok' : 'bg-primary/80')} style={{ width: `${pct}%` }} />
          </span>
          {t.detail && (
            <span className="tabular text-[11.5px] text-muted-foreground">
              {picked ? t.detail.of : Math.round(t.detail.value)} / {t.detail.of}
            </span>
          )}
          {!t.tested && <Tag tone="warn">Not tested</Tag>}
        </span>
      )}
      {t.settable && t.state !== 'done' && onToggle && (
        <span className="flex items-center gap-3">
          {ready || picked ? (
            <Button size="sm" variant={picked ? 'secondary' : 'primary'} onClick={onToggle} disabled={busy}>
              {picked ? 'Undo' : 'Set done'}
            </Button>
          ) : (
            <span className="text-[12px] text-muted-foreground">{why}</span>
          )}
          {picked && <span className="text-[12px] text-muted-foreground">Save to apply it.</span>}
        </span>
      )}
    </li>
  );
}
