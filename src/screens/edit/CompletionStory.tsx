import { ExperimentalTag, PickRow, Section, Why } from './common';

/** GET /api/completion's missedEvents (engine socialposts.py), storyFixes (storyfixes.py) and heistPrep (heistprep.py). */
type MissedEvent = { key: string; name: string; kind: string; state?: string; present?: boolean; alreadyOn?: boolean | null; canReoffer?: boolean; status?: string | null };
type StoryFix = { key: string; name: string; state: string; canFix: boolean; status?: string; photoShoot?: boolean };
type Heist = { key: string; name: string; state: string; steps: { key: string; n: number; required: boolean; done: boolean; count?: number; of?: number }[]; finaleReady: boolean };
export type StoryParts = {
  missedEvents?: { events: MissedEvent[]; default?: string; problem?: string | null } | null;
  storyFixes?: { fixes: StoryFix[]; problem?: string | null } | null;
  heistPrep?: {
    heists: Heist[];
    problem?: string | null;
    towers?: { count: number; of: number; canRaise: boolean; why: string | null } | null;
    intel?: { have: boolean; canAdd: boolean; why: string | null } | null;
  } | null;
};

// upstream ui/app.js ME_HELP / SF_HELP / HP_WHY, in this app's words
const ME_HELP: Record<string, string> = {
  collab1010: 'A Chapter 3 side task: photograph five murals, enter the code 1010 at the garage behind Slator Towing, and win a one-off ’95 Grotti Cheetah and its garage.',
  noPawsClause: 'A night-time encounter from Chapter 3 on: give Chase, a man in a fox costume, a ride away from the police on Miramar Drive in Crosstown.',
  badDriver: 'A Chapter 4 task: find Felipe at the bar in Millport before Power Play.',
};
const ME_STATE: Record<string, string> = {
  missed: 'Missed in this save.',
  unopened: 'Its post is in the save but hasn’t been opened yet, so it can still be played.',
  not_reached: 'Its post hasn’t appeared in this save yet.',
  opened: 'Its post is already marked read in this save.',
  done: 'Done in this save.',
  done_likely: 'Probably done in this save.',
  open: 'Not missed in this save: it can still turn up.',
  unknown: 'This save can’t tell yet.',
};
const SF_HELP: Record<string, string> = {
  raulCall: 'Chapter 4, Raul’s Plan: after Heavy Lifting or Photo/Shoot the story list says “Raul will call Lucia”, and the call never comes.',
};
const SF_STATE: Record<string, string> = {
  stuck: 'This save is stuck here: the step that makes Raul call is marked finished, but Making Gainz hasn’t started.',
  armed: 'Not stuck: the step that makes Raul call is waiting to fire. Play as Lucia for a few minutes.',
  done: 'Not stuck: Raul has already called in this save.',
  not_reached: 'This save hasn’t reached this point of the story yet.',
  no_sign: 'This save doesn’t show the known sign of this bug, so the fix isn’t offered.',
  unknown: 'This save can’t tell yet.',
};
const HP_STATE: Record<string, string> = { not_started: 'Not started yet', started: 'Prep under way', active: 'Prep under way', done: 'Done' };
const TOWERS_WHY: Record<string, string> = {
  not_active: 'The bank heist isn’t under way in this save. Towers can only be added after Hidden Charges and before the finale.',
  heist_done: 'The Cartel Heist is already done in this save.',
  no_towers: 'Hidden Charges isn’t done yet in this save. Play it first: it needs at least one tower.',
  all_towers: 'All three cell towers are rigged already.',
  out_of_step: 'The heist board isn’t in the order the game writes it, so it’s left alone.',
};
const INTEL_WHY: Record<string, string> = {
  has_intel: 'Monty’s intel is already in this save.',
  heist_done: 'The Cartel Heist is already done in this save.',
  not_active: 'The bank heist isn’t under way in this save.',
  no_missing_link: 'The Missing Link isn’t done yet in this save.',
  out_of_step: 'The heist board isn’t in the order the game writes it, so it’s left alone.',
};

/**
 * Save Garage's Missed events (tested on a PS5), Story fixes and Heist prep (1.55.0; Monty's intel 1.56.0), all on the
 * Completion tab. Each is offered only where the engine's read says this save can take it, and none changes a 100% line.
 * The picks are the completion edit's missedEvents ({key: 'read' | 'delivered'}), storyFixes ({key: true}) and heistPrep
 * ({towers: n, intel: true}).
 */
export function CompletionStory({
  data,
  picks,
  set,
  safe,
}: {
  data: StoryParts;
  picks: Record<string, unknown>;
  set: (k: string, label: string, v: unknown | undefined) => void;
  safe: boolean;
}) {
  const me = data.missedEvents && !data.missedEvents.problem ? data.missedEvents : null;
  const sf = data.storyFixes && !data.storyFixes.problem ? data.storyFixes : null;
  const hp = data.heistPrep && !data.heistPrep.problem ? data.heistPrep : null;
  if (!me?.events.length && !sf?.fixes.length && !hp?.heists.length) return null;

  const meP = (picks.missedEvents ?? {}) as Record<string, string>;
  const sfP = (picks.storyFixes ?? {}) as Record<string, boolean>;
  const hpP = (picks.heistPrep ?? {}) as { towers?: number; intel?: boolean };
  const put = (k: string, label: string, v: Record<string, unknown>) => set(k, label, Object.keys(v).length ? v : undefined);
  const without = <T extends Record<string, unknown>>(o: T, key: string) => Object.fromEntries(Object.entries(o).filter(([x]) => x !== key));
  const eventNames = (o: Record<string, unknown>) => (me?.events ?? []).filter((e) => o[e.key]).map((e) => e.name).join(', ');

  return (
    <Section title="Story fixes and missed events" note="Bring back a side activity you missed, fix a known story softlock, and fill in heist prep. Only what this save can take is offered, and none of it changes a 100% line.">
      {me && me.events.length > 0 && (
        <div className="flex flex-col gap-2">
          <h4 className="text-[13.5px] font-semibold">Missed events</h4>
          <p className="text-[12.5px] leading-relaxed text-muted-foreground">
            Re-offer a time-limited side activity that can no longer be started, by marking its announcement post read in the save. Confirmed in the game on a PS5, even on a save already past the story. Only the post changes: you play the activity in the game.
          </p>
          {me.events.map((e) => {
            const state = e.state ?? (e.kind === 'post' ? (e.present ? (e.alreadyOn ? 'opened' : 'unopened') : 'not_reached') : 'unknown');
            const can = !!e.canReoffer && (e.status === 'tested' || !safe);
            const on = !!meP[e.key];
            const why = e.canReoffer && !can ? 'This one is experimental: turn on Experimental features at the top to re-offer it.' : ME_STATE[state] ?? ME_STATE.unknown;
            return (
              <PickRow
                key={e.key}
                title={e.name}
                note={`${ME_HELP[e.key] ?? ''}${can ? ` ${ME_STATE[state] ?? ''}` : ''}`.trim()}
                tag={e.canReoffer ? <ExperimentalTag label={e.status === 'tested' ? 'Tested on a PS5' : 'Experimental'} /> : undefined}
                on={on}
                disabled={!can}
                why={why}
                onToggle={() => {
                  const next = on ? without(meP, e.key) : { ...meP, [e.key]: e.kind === 'post' ? (me.default ?? 'read') : true };
                  put('missedEvents', `Missed events: ${eventNames(next)}`, next);
                }}
              />
            );
          })}
        </div>
      )}

      {sf && sf.fixes.length > 0 && (
        <div className="flex flex-col gap-2">
          <h4 className="text-[13.5px] font-semibold">Story fixes</h4>
          <p className="text-[12.5px] leading-relaxed text-muted-foreground">
            Repair a known story softlock. A fix is only offered when this save shows the sign of that bug. Experimental: reported working on a PS5 by players.
          </p>
          {sf.fixes.map((f) => {
            const on = !!sfP[f.key];
            return (
              <PickRow
                key={f.key}
                title={f.name}
                note={`${SF_HELP[f.key] ?? ''}${f.canFix ? ` ${SF_STATE[f.state] ?? ''}` : ''}${on ? ' After loading the save, switch to Lucia and walk around for 2 to 3 minutes: Raul should call.' : ''}`}
                tag={f.canFix ? <ExperimentalTag /> : undefined}
                on={on}
                disabled={!f.canFix || safe}
                why={!f.canFix ? (SF_STATE[f.state] ?? SF_STATE.unknown) : 'Story fixes are experimental: turn on Experimental features at the top.'}
                onToggle={() => put('storyFixes', 'Story fix: Raul’s call', on ? without(sfP, f.key) : { ...sfP, [f.key]: true })}
              />
            );
          })}
        </div>
      )}

      {hp && hp.heists.length > 0 && (
        <div className="flex flex-col gap-2">
          <h4 className="text-[13.5px] font-semibold">Heist prep</h4>
          <ul className="grid gap-2 sm:grid-cols-2">
            {hp.heists.map((h) => (
              <li key={h.key} className="flex flex-col gap-1 rounded-xl border border-line bg-tint/[0.02] px-3 py-2">
                <span className="flex items-center justify-between gap-2 text-[13.5px] font-medium">
                  {h.name}
                  <span className="text-[12px] font-normal text-muted-foreground">{HP_STATE[h.state] ?? h.state}</span>
                </span>
                <span className="text-[12px] text-muted-foreground">
                  {h.steps.map((s) => `Step ${s.n}${s.count != null ? ` (towers ${s.count}/${s.of})` : ''}: ${s.done ? 'done' : s.required ? 'to do' : 'optional'}`).join(' · ')}
                  {h.state !== 'done' && h.finaleReady ? ' · Finale ready' : ''}
                </span>
              </li>
            ))}
          </ul>
          {hp.towers && (
            <PickRow
              title={`Rig all ${hp.towers.of} cell towers`}
              note={`For Hidden Charges, before The Cartel Heist’s finale: adds the towers still missing (${hp.towers.count} of ${hp.towers.of} now), written as the game writes one.`}
              tag={hp.towers.canRaise ? <ExperimentalTag label="Experimental, not tested on a PS5" /> : undefined}
              on={!!hpP.towers}
              disabled={!hp.towers.canRaise || safe}
              why={!hp.towers.canRaise ? (TOWERS_WHY[hp.towers.why ?? ''] ?? 'Not offered for this save.') : 'Heist prep is experimental: turn on Experimental features at the top.'}
              onToggle={() => put('heistPrep', 'Heist prep', hpP.towers ? without(hpP, 'towers') : { ...hpP, towers: hp.towers!.of })}
            />
          )}
          {hp.intel && (
            <PickRow
              title="Monty’s intel"
              note="From The Missing Link: the record the game writes when Monty answers Raul’s questions, and leaves out when he dies first. The Cartel Heist’s lines about the cartel’s lockboxes depend on it."
              tag={hp.intel.canAdd ? <ExperimentalTag label="Experimental, not tested on a PS5" /> : undefined}
              on={!!hpP.intel}
              disabled={!hp.intel.canAdd || safe}
              why={!hp.intel.canAdd ? (hp.intel.have ? INTEL_WHY.has_intel : (INTEL_WHY[hp.intel.why ?? ''] ?? 'Not offered for this save.')) : 'Heist prep is experimental: turn on Experimental features at the top.'}
              onToggle={() => put('heistPrep', 'Heist prep', hpP.intel ? without(hpP, 'intel') : { ...hpP, intel: true })}
            />
          )}
          {safe && (hp.towers?.canRaise || hp.intel?.canAdd) && <Why>Turn on Experimental features at the top to fill in heist prep.</Why>}
        </div>
      )}
    </Section>
  );
}
