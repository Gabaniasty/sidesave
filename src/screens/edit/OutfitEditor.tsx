import { AlertTriangle, Check, Eraser, Loader2, Lock, Plus, RotateCcw, Shirt, Undo2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Outfit3D } from '../../components/Outfit3D';
import { Thumb } from '../../components/Thumb';
import { Button } from '../../components/ui';
import { cn } from '../../lib/cn';
import { whoName, type Draft, type OETarget, type Who } from '../../lib/draft';
import { useLoad } from '../../lib/engine';
import { api, q } from '../../lib/sg';
import type { Thumbs } from '../../lib/thumbs';
import { ExperimentalTag, SearchBox, Section, Unavailable } from './common';

/** One garment of an outfit record as the engine reads it (outfiteditor.read). */
type OEKit = { id: string; state: string; label?: string | null; slot?: string | null; cat?: string | null; owned?: boolean };
type OESlot = { slot: string; empty: boolean; leftover?: boolean; unknown?: boolean; label: string; labelName: string | null; flag: number; listed?: boolean; kits: OEKit[] };
type OEChar = {
  key: Who;
  problem: string | null;
  problemDetail?: string | null;
  current: { slot: string; kits: OEKit[] } | null;
  slots: OESlot[];
  labels: { hash: string; name: string | null }[];
  states: { hash: string; name: string | null }[];
  shown: Record<string, string[]>;
  owned: string[] | null;
  untested: string[];
  modelStates: Record<string, string>;
  guessStates?: Record<string, string>;
};
type OEData = { characters: OEChar[]; maxKits: number; generic: string };
type CheckResult = {
  problems?: Partial<Record<Who, Record<string, string[]>>>;
  refused?: string;
  field?: string;
  detail?: string | null;
  pieces?: Partial<Record<Who, Record<string, Record<string, string[]>>>>;
};
/** A catalogue garment: its readable name, category and wardrobe slot. */
export type Garment = { id: string; name: string; cat?: string; s?: string };

// the engine's findings in plain words (upstream ui/app.js oeSay / oeErr)
const SAY: Record<string, string> = {
  not_compatible: 'A piece is made for the other character. Take it off to save.',
  unverified_garment: 'A piece may not show in the game: neither the catalogue nor a game-written save shows it for this character. Take it off to save.',
  unowned_garment: 'A piece can’t be added to the wardrobe, and outfits mixed with pieces like that were hidden in the game. Take it off to save.',
  garment_dropped: 'A piece was dropped by the game on a PS5. Take it off to save.',
  hides_outfit: 'A piece made the game hide a whole outfit on a PS5. Take it off to save.',
  slot_clash: 'Two pieces cover the same part of the body, which hides the outfit in the game. Take one of them off.',
  unknown_state: 'A piece is worn in a way the game hasn’t used for it, so it may show differently. Pick another way of wearing it, or allow it.',
  unknown_label: 'The outfit’s name is a game title no outfit uses. Pick another name, or allow it.',
  slot_worn: 'This is the outfit being worn, which the game keeps as it is. Pick another slot.',
  too_many_kits: 'An outfit holds at most 60 pieces. Take some off.',
  outfit_slot_twice: 'This slot is also changed under Saved outfits. Undo it there first.',
  bad_state: 'A piece has a way of wearing the game doesn’t know. Pick another.',
  bad_label: 'The outfit’s name isn’t one the game knows. Pick another.',
  unverified_flag: 'The outfit’s flag isn’t one the game wrote for it.',
};
const ALLOWABLE = new Set(['unknown_state', 'unknown_label']);
const say = (c: string) => SAY[c] ?? `The engine refused it (${c}).`;
const SHOW = 60;

/**
 * The Outfit editor (Save Garage 1.52+, engine outfiteditor.py; experimental): make or change one of a character's
 * saved outfits piece by piece. Pick a slot; "What you're wearing" lists its pieces with pictures (Take off, and Keep on
 * to put a taken-off piece back, how each is worn); Try on adds a piece from the wardrobe in place of the one at the
 * same part of the body; the character shows it in 3D; Undo steps back. A moment after each change the engine checks
 * the outfit (POST /api/outfit-editor/check) and says what would stop it being saved. The edit is the save job's
 * `outfitEditor`.
 */
export function OutfitEditor({
  who,
  file,
  draft,
  setDraft,
  thumbs,
  garments,
}: {
  who: Who;
  file: string;
  draft: Draft;
  setDraft: (f: (d: Draft) => Draft) => void;
  thumbs: Thumbs | null;
  garments: Map<string, Garment>;
}) {
  const oe = useLoad<OEData>('/api/outfit-editor' + q(file));
  const [sel, setSel] = useState<string | null>(null);
  const [find, setFind] = useState('');
  const [lit, setLit] = useState<string | null>(null);
  const [check, setCheck] = useState<{ busy: boolean; r: CheckResult | null; err?: string }>({ busy: false, r: null });
  const hist = useRef<Record<string, string[]>>({});
  const c = oe.data?.characters.find((x) => x.key === who);
  const mine = draft.outfitEditor?.[who];
  const edit = mine?.slots ?? {};
  const savedOutfits = draft.outfits[who];
  const staged = new Set([...(savedOutfits?.clear ?? []), ...Object.values(savedOutfits?.place ?? {})]);

  // the engine's check, a moment after each change (nothing is written)
  const sent = JSON.stringify(draft.outfitEditor ?? {});
  useEffect(() => {
    const all = Object.fromEntries(
      Object.entries(draft.outfitEditor ?? {})
        .filter(([, v]) => v && Object.keys(v.slots).length)
        .map(([k, v]) => [k, { slots: v!.slots, acknowledgeUnverified: !!v!.ack }]),
    );
    if (!Object.keys(all).length) {
      setCheck({ busy: false, r: null });
      return;
    }
    let live = true;
    setCheck((x) => ({ ...x, busy: true }));
    const t = setTimeout(() => {
      api<CheckResult>('/api/outfit-editor/check', { file, edit: all })
        .then((r) => live && setCheck({ busy: false, r }))
        .catch((e) => live && setCheck({ busy: false, r: null, err: (e as Error)?.message || 'The check didn’t run.' }));
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [sent, file]); // eslint-disable-line react-hooks/exhaustive-deps

  // a StateName's word, where the engine knows it (`name` is null where it doesn't)
  const states = useMemo(() => new Map((c?.states ?? []).map((s) => [s.hash, s.name ? s.name.replace(/_/g, ' ') : `0x${s.hash.toUpperCase()}`])), [c]);
  const owned = useMemo(() => new Set(c?.owned ?? []), [c]);

  if (oe.loading) return <Section title="Outfit editor"><p className="text-[13px] text-muted-foreground">Reading the outfits…</p></Section>;
  if (oe.error || !oe.data || !c) return <Section title="Outfit editor"><Unavailable why={oe.error} /></Section>;
  if (c.problem)
    return (
      <Section title="Outfit editor">
        <Unavailable why={`${whoName(who)}’s outfits aren’t laid out the way the editor expects, so they’re left alone.${c.problemDetail ? ` (${c.problemDetail})` : ''}`} />
      </Section>
    );

  const generic = oe.data.generic;
  const worn = c.current?.slot ?? null;
  const orig = (sl: OESlot): OETarget | null => (sl.empty ? null : { kits: sl.kits.map((k) => [k.id, k.state]), label: sl.label, flag: sl.flag });
  const now = (sl: OESlot): OETarget | null => (sl.slot in edit ? edit[sl.slot] : orig(sl));
  const slotN = (s: string) => c.slots.findIndex((x) => x.slot === s) + 1;
  const kitInfo = (id: string): { name: string; cat?: string | null; s?: string | null } => {
    for (const x of [c.current, ...c.slots]) {
      const k = x?.kits.find((z) => z.id === id);
      if (k?.label) return { name: k.label, cat: k.cat, s: k.slot ?? garments.get(id)?.s };
    }
    const g = garments.get(id);
    return g ? { name: g.name, cat: g.cat, s: g.s } : { name: `Piece ${id.toUpperCase()}` };
  };
  const labelName = (h: string) => c.labels.find((l) => l.hash === h)?.name ?? (h === oe.data!.generic ? 'Outfit' : h === '00000000' ? 'No name' : `0x${h.toUpperCase()}`);
  // how a newly tried-on piece is worn: a way seen on it, else its model's other colours', else the engine's guess
  const stateFor = (id: string) => c.shown[id]?.[0] ?? c.modelStates[id] ?? c.guessStates?.[id] ?? '44e21c90';

  const slot = c.slots.find((x) => x.slot === sel) ?? null;
  const target = slot ? now(slot) : null;
  const base = slot ? orig(slot) : null;

  const setTarget = (t: OETarget | null, undoable = true) => {
    if (!slot) return;
    const cur = now(slot);
    if (undoable) (hist.current[`${who}:${slot.slot}`] ??= []).push(JSON.stringify(cur));
    const fixed = t && !t.kits.length ? { ...t, flag: 0 } : t;
    const same = JSON.stringify(fixed) === JSON.stringify(orig(slot));
    const nm = fixed ? `Slot ${slotN(slot.slot)}: ${labelName(fixed.label)}, ${fixed.kits.length} piece${fixed.kits.length === 1 ? '' : 's'}` : `Slot ${slotN(slot.slot)}: emptied`;
    setDraft((d) => {
      const curW = d.outfitEditor?.[who] ?? { slots: {} };
      const slots = { ...curW.slots };
      const names = { ...(curW.names ?? {}) };
      if (same) {
        delete slots[slot.slot];
        delete names[slot.slot];
      } else {
        slots[slot.slot] = fixed;
        names[slot.slot] = nm;
      }
      return { ...d, outfitEditor: { ...d.outfitEditor, [who]: Object.keys(slots).length ? { ...curW, slots, names } : undefined } };
    });
  };
  const undo = () => {
    const h = slot && hist.current[`${who}:${slot.slot}`];
    const prev = h?.pop();
    if (prev !== undefined) setTarget(JSON.parse(prev), false);
  };
  const kits = target?.kits ?? [];
  const wearing = new Set(kits.map(([id]) => id));
  const takenOff = (base?.kits ?? []).filter(([id]) => !wearing.has(id));
  const takeOff = (id: string) => target && setTarget({ ...target, kits: target.kits.filter(([g]) => g !== id) });
  const keepOn = (k: [string, string]) => setTarget({ label: target?.label ?? base?.label ?? generic, flag: target?.flag ?? 0, kits: [...kits, k] });
  // a piece tried on takes the place of the one worn at the same part of the body (two there hide the outfit)
  const tryOn = (id: string) => {
    const s = kitInfo(id).s;
    const rest = kits.filter(([g]) => g !== id && !(s && kitInfo(g).s === s));
    setTarget({ label: target?.label ?? generic, flag: target?.flag ?? 0, kits: [...rest, [id, stateFor(id)]] });
    setLit(id);
  };

  // the check's word on this slot
  const r = check.r;
  const pieceCodes = (slot && r?.pieces?.[who]?.[slot.slot]) || {};
  const refusedHere = !!r?.refused && (!r.field || r.field === `${who}:${slot?.slot}`);
  const problems = (slot && r?.problems?.[who]?.[slot.slot]) || [];
  const allowable = problems.filter((p) => ALLOWABLE.has(p));

  const needle = find.trim().toLowerCase();
  const pool = needle
    ? [...owned]
        .map((id) => ({ id, ...kitInfo(id) }))
        .filter((g) => !wearing.has(g.id) && `${g.name} ${g.cat ?? ''} ${g.id}`.toLowerCase().includes(needle))
        .slice(0, SHOW)
    : [];

  return (
    <Section
      title="Outfit editor"
      note={`Make or change one of ${whoName(who)}’s saved outfits piece by piece, and see it in 3D. The engine checks each change and says what would stop it being saved.`}
      action={<ExperimentalTag label="Experimental" />}
    >
      <p className="rounded-xl bg-warn-soft px-4 py-3 text-[13px] leading-relaxed text-warn">
        Experimental. Outfits the editor writes have shown up and could be worn on a PS5, but not every piece and way of wearing it is tested. Keep a backup of the save.
      </p>
      <div className="flex flex-col gap-1.5">
        <h4 className="text-[13px] font-medium text-muted-foreground">Pick an outfit slot to edit</h4>
        <ol className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 xl:grid-cols-4">
          {c.slots.map((s, i) => {
            const t = now(s);
            const lock = s.slot === worn ? 'Being worn: the game keeps it as it is' : s.listed === false ? 'Slot 6: the game doesn’t show it' : staged.has(s.slot) ? 'Changed under Saved outfits' : null;
            const on = s.slot === sel;
            return (
              <li key={s.slot}>
                <button
                  type="button"
                  disabled={!!lock}
                  aria-pressed={on}
                  onClick={() => {
                    setSel(s.slot);
                    setFind('');
                    setLit(null);
                  }}
                  title={lock ?? undefined}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[12.5px] transition-colors disabled:cursor-not-allowed disabled:opacity-55',
                    on ? 'border-primary/60 bg-select-soft' : s.slot in edit ? 'border-primary/30 bg-tint/[0.04]' : 'border-line bg-tint/[0.02] hover:border-line-strong',
                  )}
                >
                  <span className="tabular w-5 shrink-0 text-muted-foreground">{i + 1}</span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-medium">{t ? labelName(t.label) : 'Empty'}</span>
                    <span className="truncate text-[11px] text-muted-foreground">
                      {lock ?? (s.slot in edit ? 'Edited' : t ? `${t.kits.length} piece${t.kits.length === 1 ? '' : 's'}` : 'Make a new outfit here')}
                    </span>
                  </span>
                  {lock && <Lock className="ml-auto size-3.5 shrink-0 text-muted-foreground" />}
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      {slot && (
        <div className="@container">
          <div className="grid items-start gap-5 @4xl:grid-cols-[minmax(0,1fr)_300px]">
            <div className="flex min-w-0 flex-col gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-[15px] font-medium">Slot {slotN(slot.slot)}</h4>
                <label className="flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
                  Name
                  <select
                    value={target?.label ?? generic}
                    onChange={(e) => setTarget({ label: e.target.value, flag: target?.flag ?? 0, kits })}
                    className="max-w-[16rem] rounded-md border border-line bg-surface px-1.5 py-1 text-[12.5px] text-foreground"
                  >
                    {!c.labels.some((l) => l.hash === (target?.label ?? generic)) && <option value={target?.label ?? generic}>{labelName(target?.label ?? generic)}</option>}
                    <option value={generic}>Outfit</option>
                    {c.labels.filter((l) => l.hash !== generic).map((l) => (
                      <option key={l.hash} value={l.hash}>
                        {l.name ?? `0x${l.hash.toUpperCase()}`}
                      </option>
                    ))}
                  </select>
                </label>
                <span className="ml-auto flex flex-wrap gap-1.5">
                  <Button variant="secondary" size="sm" disabled={!hist.current[`${who}:${slot.slot}`]?.length} onClick={undo}>
                    <Undo2 className="size-3.5" /> Undo
                  </Button>
                  <Button variant="ghost" size="sm" disabled={!(slot.slot in edit)} onClick={() => setTarget(base)}>
                    <RotateCcw className="size-3.5" /> Back to the save’s
                  </Button>
                  <Button variant="ghost" size="sm" disabled={!target} onClick={() => setTarget(null)}>
                    <Eraser className="size-3.5" /> Empty this slot
                  </Button>
                </span>
              </div>

              <CheckLine
                busy={check.busy}
                err={check.err}
                edited={slot.slot in edit}
                refused={refusedHere ? r!.refused! : null}
                problems={problems}
                ack={!!mine?.ack}
                onAck={(v) => setDraft((d) => ({ ...d, outfitEditor: { ...d.outfitEditor, [who]: { ...(d.outfitEditor?.[who] ?? { slots: {} }), ack: v } } }))}
                allowable={allowable.length > 0}
              />

              <div className="flex flex-col gap-2">
                <h5 className="text-[13.5px] font-semibold">What you’re wearing {kits.length > 0 && <span className="font-normal text-muted-foreground">· {kits.length} of {oe.data.maxKits} pieces</span>}</h5>
                {kits.length === 0 ? (
                  <p className="text-[13px] text-muted-foreground">Nothing yet. Search the wardrobe below and try pieces on.</p>
                ) : (
                  <ul className="grid gap-2 @xl:grid-cols-2">
                    {kits.map(([id, st]) => {
                      const k = kitInfo(id);
                      const codes = pieceCodes[id] ?? [];
                      const seen = c.shown[id] ?? [];
                      return (
                        <li
                          key={id}
                          onMouseEnter={() => setLit(id)}
                          className={cn('flex items-center gap-3 rounded-xl border p-2', codes.length ? 'border-warn/50 bg-warn-soft/40' : 'border-line bg-tint/[0.02]', lit === id && 'ring-1 ring-primary/50')}
                        >
                          <Thumb src={thumbs?.url(who, id)} alt="" className="size-14 shrink-0 rounded-lg" fallback={<Shirt className="size-5 text-white/60" strokeWidth={1.5} />} />
                          <div className="flex min-w-0 flex-1 flex-col gap-1">
                            <span className="truncate text-[13px] font-medium" title={k.name}>{k.name}</span>
                            <select
                              aria-label={`How ${k.name} is worn`}
                              value={st}
                              onChange={(e) => setTarget({ label: target!.label, flag: target!.flag, kits: kits.map(([g, s]) => [g, g === id ? e.target.value : s] as [string, string]) })}
                              className="w-full rounded-md border border-line bg-surface px-1.5 py-0.5 text-[12px] text-foreground"
                            >
                              {seen.length > 0 && (
                                <optgroup label="Seen on this piece">
                                  {seen.map((h) => <option key={h} value={h}>{states.get(h) ?? h}</option>)}
                                </optgroup>
                              )}
                              <optgroup label="Not seen on it (unverified)">
                                {[...(seen.includes(st) || c.states.some((s) => s.hash === st) ? [] : [st]), ...c.states.map((s) => s.hash).filter((h) => !seen.includes(h))].map((h) => (
                                  <option key={h} value={h}>{states.get(h) ?? `0x${h.toUpperCase()}`}</option>
                                ))}
                              </optgroup>
                            </select>
                            {codes.map((cd) => (
                              <span key={cd} className="flex items-start gap-1 text-[11.5px] leading-snug text-warn">
                                <AlertTriangle className="mt-0.5 size-3 shrink-0" /> {say(cd)}
                              </span>
                            ))}
                          </div>
                          <Button variant="ghost" size="sm" onClick={() => takeOff(id)} aria-label={`Take off ${k.name}`}>
                            <X className="size-3.5" /> Take off
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {takenOff.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[12px] text-muted-foreground">Taken off</span>
                    <ul className="flex flex-wrap gap-1.5">
                      {takenOff.map((kk) => (
                        <li key={kk[0]} className="flex items-center gap-2 rounded-lg border border-dashed border-line py-1 pr-1 pl-1.5">
                          <Thumb src={thumbs?.url(who, kk[0])} alt="" className="size-8 rounded-md opacity-60" fallback={<Shirt className="size-3.5 text-white/50" />} />
                          <span className="max-w-[12rem] truncate text-[12px] text-muted-foreground line-through">{kitInfo(kk[0]).name}</span>
                          <Button variant="secondary" size="sm" onClick={() => keepOn(kk)}>
                            Keep on
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h5 className="text-[13.5px] font-semibold">Try on pieces from {whoName(who)}’s wardrobe</h5>
                  <SearchBox value={find} onChange={setFind} placeholder="Search: jacket, sneakers, cap…" />
                </div>
                <p className="text-[12px] text-muted-foreground">
                  {owned.size.toLocaleString('en-US')} pieces in the wardrobe. A piece goes in place of the one at the same part of the body.
                </p>
                {needle && pool.length === 0 && <p className="text-[13px] text-muted-foreground">Nothing in the wardrobe matches that.</p>}
                {pool.length > 0 && (
                  <ul className="grid grid-cols-2 gap-2 @lg:grid-cols-3 @3xl:grid-cols-4">
                    {pool.map((g) => (
                      <li key={g.id}>
                        <button
                          type="button"
                          onClick={() => tryOn(g.id)}
                          onMouseEnter={() => setLit(g.id)}
                          className="flex w-full items-center gap-2 rounded-xl border border-line bg-tint/[0.02] p-1.5 text-left hover:border-line-strong"
                        >
                          <Thumb src={thumbs?.url(who, g.id)} alt="" className="size-11 shrink-0 rounded-lg" fallback={<Shirt className="size-4 text-white/60" strokeWidth={1.5} />} />
                          <span className="flex min-w-0 flex-col">
                            <span className="line-clamp-2 text-[12px] leading-tight">{g.name}</span>
                            <span className="flex items-center gap-1 text-[11px] text-primary">
                              <Plus className="size-3" /> Try on
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <aside className="flex flex-col gap-2 @4xl:sticky @4xl:top-2">
              <Outfit3D who={who} ids={kits.map(([id]) => id)} lit={lit} title={target ? labelName(target.label) : 'Empty'} />
            </aside>
          </div>
        </div>
      )}
    </Section>
  );
}

function CheckLine({
  busy,
  err,
  edited,
  refused,
  problems,
  ack,
  onAck,
  allowable,
}: {
  busy: boolean;
  err?: string;
  edited: boolean;
  refused: string | null;
  problems: string[];
  ack: boolean;
  onAck: (v: boolean) => void;
  allowable: boolean;
}) {
  if (!edited) return null;
  if (busy)
    return (
      <p className="flex items-center gap-2 text-[12.5px] text-muted-foreground" role="status">
        <Loader2 className="size-3.5 animate-spin" /> Checking the outfit…
      </p>
    );
  if (err) return <p className="rounded-xl bg-warn-soft px-3 py-2 text-[12.5px] text-warn" role="alert">The engine’s check didn’t run: {err}</p>;
  if (refused)
    return (
      <p className="flex items-start gap-2 rounded-xl bg-bad/10 px-3 py-2 text-[12.5px] leading-relaxed text-bad" role="alert">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" />
        <span>
          <b className="font-medium">Can’t be saved yet.</b> {say(refused)}
        </span>
      </p>
    );
  if (problems.length)
    return (
      <div className="flex flex-col gap-2 rounded-xl bg-warn-soft px-3 py-2 text-[12.5px] leading-relaxed text-warn" role="status">
        {problems.map((p) => (
          <span key={p} className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {say(p)}
          </span>
        ))}
        {allowable && (
          <label className="flex items-center gap-2 text-foreground">
            <input type="checkbox" checked={ack} onChange={(e) => onAck(e.target.checked)} className="size-4 accent-[var(--color-primary)]" />
            Allow it for {problems.length > 1 ? 'these outfits' : 'this outfit'} (experimental: it may show differently in the game)
          </label>
        )}
        {(!ack || !problems.every((p) => ALLOWABLE.has(p))) && (
          <span className="text-[12px]">The engine will refuse to save the edits until this is fixed{allowable ? ' or allowed' : ''}.</span>
        )}
      </div>
    );
  return (
    <p className="flex items-center gap-2 text-[12.5px] text-ok" role="status">
      <Check className="size-4" /> The engine checked this outfit: it can be saved.
    </p>
  );
}
