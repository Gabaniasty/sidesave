import { Award, Check, Gamepad2, ShieldAlert, Trophy as TrophyIcon, Undo2 } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { Button, Tag } from '../../components/ui';
import { Callout } from '../../kit/Page';
import { Ring } from '../../kit/Loader';
import { rise, stagger } from '../../kit/motion';
import { cn } from '../../lib/cn';
import type { Draft, LevelKey, StatEdit, Who } from '../../lib/draft';
import { useLoad } from '../../lib/engine';
import { api, errorText, q } from '../../lib/sg';
import { COVER, EXP_CHOICE, EXP_LABEL, PARTS, type Comp } from './Completion';
import { ExperimentalTag, Group, List, ListRow, Loading, MoreOptions, NowAfter, QuickCard, QuickPicks, Unavailable, type TabProps } from './common';
import { PickListRow, SubHead } from './CompletionStory';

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

  const showAwards = !!A && !A.problem && A.of > 0;
  const moreGroups = (showAwards ? 1 : 0) + (notSettable.length ? 1 : 0) + 1;

  const allSet = open.length > 0 && pickedCount > 0 && todo.length === 0;

  return (
    <motion.div variants={stagger(0.06)} initial="initial" animate="enter" className="flex max-w-[880px] flex-col gap-8">
      <motion.section variants={rise} className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <span className="text-[14px] text-muted-foreground">Trophy progress done in this save</span>
          <NowAfter
            now={`${doneNow} of ${list.length}`}
            after={pickedCount > 0 ? `${doneNow + pickedCount} of ${list.length}` : undefined}
            className="gap-x-4 text-[44px] leading-none font-semibold tracking-[-0.035em] [&>span:first-child]:decoration-2"
          />
          <p className="max-w-[68ch] text-[14px] leading-relaxed text-muted-foreground">
            {settable.length} can be set here. Trophies themselves are kept on your PS5 and PSN, not in the save: this sets the save progress behind them, and the game
            awards them the next time it checks (usually when you play the related activity).
          </p>
        </div>
        <QuickPicks className="sm:grid-cols-1">
          <QuickCard
            icon={TrophyIcon}
            title={open.length === 0 ? 'Every trophy you can set is done' : allSet ? `Progress set for ${pickedCount} ${pickedCount === 1 ? 'trophy' : 'trophies'}` : `Set progress for ${todo.length} ${todo.length === 1 ? 'trophy' : 'trophies'}`}
            tag={busy ? <Ring className="size-4 text-select" /> : undefined}
            now={`${doneNow} of ${list.length} done`}
            after={`${doneNow + pickedCount} of ${list.length}`}
            note={
              allSet
                ? 'Press Review and send to write them into your save. Pick again to take them back.'
                : 'Their checklist lines, every stunt jump, the whole map or the top level, at the game’s own totals.'
            }
            on={allSet}
            onToggle={() => void (allSet ? apply(open.filter((t) => picked(t)), false) : apply(todo, true))}
            disabled={busy || (!allSet && todo.length === 0)}
            why={
              open.length === 0
                ? 'Every trophy this save can set is done already.'
                : expOnly.length
                  ? 'The rest need Experimental features: turn it on at the top.'
                  : 'Nothing left to set here.'
            }
          />
        </QuickPicks>
      </motion.section>

      {(err || (done > 0 && !err)) && (
        <motion.div variants={rise}>
          {err ? (
            <Callout tone="bad" title="Couldn’t set that">
              {err}
            </Callout>
          ) : (
            <Callout tone="ok" icon={Check} title={`Marked ${done} ${done === 1 ? 'trophy' : 'trophies'}`}>
              They’re under Your changes. Press Review and send to write them into your save.
            </Callout>
          )}
        </motion.div>
      )}

      <motion.div variants={rise}>
        <Group
          title="Trophies you can set here"
          count={settable.length}
          note="Setting one puts its progress at the game’s own total in your save. The game decides the trophy when you next play."
        >
          {expOnly.length > 0 && (
            <p className="text-[13.5px] leading-relaxed text-muted-foreground">
              {expOnly.length} more ({expOnly.map((t) => t.name).join(', ')}) need Experimental features. Turn it on at the top to set {expOnly.length === 1 ? 'it' : 'them'}.
            </p>
          )}
          <List>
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
          </List>
        </Group>
      </motion.div>

      <motion.div variants={rise}>
        <MoreOptions id="trophies" count={moreGroups} picked={awardsOn ? 1 : 0}>
          <div className="flex flex-col gap-10">
            {showAwards && (
              <Group title="Profile awards">
                <List>
                  <PickListRow
                    icon={Award}
                    title={`Mark all ${A!.of} profile awards done`}
                    tag={<ExperimentalTag />}
                    note={`Your save holds ${A!.of} profile-wide awards (one per trophy except the Platinum); ${A!.done} are done. A 100% save has all of them. Whether the game then awards the trophies hasn’t been tested.`}
                    on={awardsOn}
                    disabled={A!.done >= A!.of || safe}
                    why={safe && A!.done < A!.of ? 'Turn on Experimental features at the top to use this.' : undefined}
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
                </List>
              </Group>
            )}

            {notSettable.length > 0 && (
              <Group title="Play these in the game" count={notSettable.length} note="These can’t be set from a save. Here’s why, and what to do.">
                <div className="flex flex-col gap-7">
                  {Object.keys(REASON).map((kind) => {
                    const rows = notSettable.filter((t) => t.reason === kind);
                    if (!rows.length) return null;
                    return (
                      <div key={kind} className="flex flex-col gap-3">
                        <SubHead title={REASON_TITLE[kind] ?? 'Play it'}>{REASON[kind]}</SubHead>
                        <List>
                          {rows.map((t) => (
                            <TrophyRow key={t.id} t={t} />
                          ))}
                        </List>
                      </div>
                    );
                  })}
                </div>
              </Group>
            )}

            <Group title="Good to know">
              <List>
                <ListRow icon={Gamepad2} title="Cheats switch trophies off" note="Using a cheat in the game turns trophies off for that session. Load the save without using cheats to earn them." />
                <ListRow icon={ShieldAlert} title="Trophy sites can flag it" note="Sites like PSNProfiles may flag trophy lists earned with a save editor." />
              </List>
            </Group>
          </div>
        </MoreOptions>
      </motion.div>
    </motion.div>
  );
}

/** A plain heading for each group of trophies that can't be set. */
const REASON_TITLE: Record<string, string> = {
  story: 'Story missions',
  hundred: 'The true 100%',
  oneoff: 'One-off moments',
  money: 'Spending and buying',
  waink: 'WAiNK spots',
  gangs: 'Gang clears',
  mirror: 'The Criminal Profile',
  platinum: 'The Platinum',
};

/** One trophy in a List: its grade as a coloured medal, its name and what it asks, the progress now → after, Set done. */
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
  const open = t.settable && t.state !== 'done';
  const now = t.detail && t.detail.of ? `${Math.round(t.detail.value).toLocaleString('en-US')} of ${t.detail.of.toLocaleString('en-US')}` : null;
  const after = picked && t.detail && t.detail.of ? `${t.detail.of.toLocaleString('en-US')} of ${t.detail.of.toLocaleString('en-US')}` : picked ? 'Done' : undefined;
  return (
    <div className={cn('flex items-center gap-4 border-b border-line px-5 py-4 transition-colors duration-300 last:border-b-0', picked && open && 'bg-select-soft/50')}>
      <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-black/5" style={{ background: color }} title={label}>
        <Award className="size-[18px] text-black/60" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2 text-[15px] font-medium tracking-[-0.005em]">
          {t.name}
          {t.hidden && <Tag>Hidden</Tag>}
          {open && !t.tested && <Tag tone="warn">Not tested</Tag>}
        </span>
        <span className="text-[13px] leading-relaxed text-muted-foreground">
          {label} · {t.req}
        </span>
        {open && onToggle && !(ready || picked) && <span className="text-[13px] text-warn">{why}</span>}
        {open && picked && <span className="text-[13px] text-select">Set. Press Review and send to write it into your save.</span>}
      </span>
      {open && (now || after) && <NowAfter now={now ?? 'Not done'} after={after} className="shrink-0 justify-end text-right" />}
      {t.state === 'done' ? (
        <Tag tone="ok">Done in save</Tag>
      ) : (
        open &&
        onToggle &&
        (ready || picked) && (
          <Button variant={picked ? 'ghost' : 'secondary'} size="sm" onClick={onToggle} disabled={busy}>
            {picked ? <Undo2 className="size-3.5" /> : <Check className="size-3.5" />}
            {picked ? 'Undo' : 'Set done'}
          </Button>
        )
      )}
    </div>
  );
}
