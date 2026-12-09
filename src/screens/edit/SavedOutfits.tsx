import { Box, Check, Eye, FlaskConical, Lock, Plus, Replace, Shirt, Undo2 } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Outfit3D } from '../../components/Outfit3D';
import { Thumb } from '../../components/Thumb';
import { Button, Tag } from '../../components/ui';
import { cn } from '../../lib/cn';
import type { Who } from '../../lib/draft';
import { whoName } from '../../lib/draft';
import { outfitArtFor, type OutfitArt, type Thumbs } from '../../lib/thumbs';
import { Chips, Explain, SearchBox, Section, Unavailable, Why, type TabProps } from './common';

/** One garment of a bundled outfit (engine outfits.read). */
export type OGarment = { id: string; state?: string; catalog?: boolean; owned?: boolean | null; n?: string | null };
/** A bundled outfit the engine offers (engine/outfits.py read, 1.56.0). */
export type OOutfit = {
  id: string;
  name: string | null;
  variant?: string | null;
  number: number;
  slot?: string;
  src?: string;
  tested?: boolean;
  notes?: string[];
  gameOutfit?: string | null;
  story?: boolean;
  title?: string;
  group?: string;
  chapter?: number;
  /** what adding it on its own would do: into an empty slot, already in a slot (at), or no room */
  state: 'add' | 'has' | 'slot_in_use' | null;
  at?: string | null;
  trunkPieces?: string[];
  garments?: OGarment[];
};
export type OSlot = {
  slot: string;
  number?: number;
  empty: boolean;
  has: string | null;
  listed?: boolean;
  leftover?: boolean;
  worn?: boolean;
  unknown?: boolean;
  pieces?: number;
  labelName?: string | null;
  kits?: { id: string; state: string }[];
};
export type OChar = {
  key: Who;
  name: string;
  problem: string | null;
  itemsProblem?: string | null;
  free?: number | null;
  inUse?: number | null;
  over?: boolean | null;
  leftovers?: number | null;
  outfits: OOutfit[];
  outfitSlots?: OSlot[] | null;
};

type Pick = { ids: string[]; clear: string[]; place: Record<string, string> };

/**
 * Where each outfit goes once the edit is applied: engine/outfits.py _plan, run here on what the page knows so every
 * card can say which slot it fills, or that there is no room (1.56.0). Cleared slots are emptied first; the player's
 * places (a Replace) go into their slots; the rest, in the engine's order, into the first free listed slot the save
 * lists, skipping slot 6 (the game doesn't list it) and slots holding a record Save Garage doesn't know, while fewer
 * than `limit` (10) slots are filled. An outfit a slot already holds (one not being cleared) stays where it is.
 */
export function planOutfits(c: OChar, limit: number, p: Pick, edited: Record<string, unknown> = {}) {
  // the Outfit editor's changes come first in the engine's save job: a slot it sets is taken, one it empties is free
  const slots = (c.outfitSlots ?? []).map((s) => (s.slot in edited ? { ...s, empty: !edited[s.slot], unknown: false, has: null } : s));
  const clear = new Set(p.clear);
  const vacant = slots.filter((s) => clear.has(s.slot) || s.empty).map((s) => s.slot);
  const free = vacant.filter((sl) => {
    const s = slots.find((x) => x.slot === sl)!;
    return s.listed !== false && !s.unknown;
  });
  const held = new Set(c.outfits.filter((o) => o.at && !clear.has(o.at) && !(o.at in edited)).map((o) => o.id));
  let filled = slots.length - vacant.length;
  const chosen = new Set(Object.values(p.place));
  const where = new Map<string, string>();
  const state = new Map<string, 'add' | 'has' | 'full'>();
  const put = (id: string, sl: string) => {
    free.splice(free.indexOf(sl), 1);
    filled++;
    where.set(id, sl);
    state.set(id, 'add');
  };
  const adds = c.outfits.filter((o) => p.ids.includes(o.id)).map((o) => o.id); // the engine's order
  for (const id of adds.filter((i) => p.place[i])) {
    const sl = p.place[id];
    const s = slots.find((x) => x.slot === sl);
    const replace = !!s && !s.empty;
    if (held.has(id)) state.set(id, 'has');
    else if (free.includes(sl) && (replace || filled < limit)) put(id, sl);
    else state.set(id, 'full');
  }
  for (const id of adds.filter((i) => !p.place[i])) {
    const avail = free.filter((s) => !chosen.has(s));
    if (held.has(id)) state.set(id, 'has');
    else if (avail.length && filled < limit) put(id, avail[0]);
    else state.set(id, 'full');
  }
  return { where, state, filled, freeLeft: Math.max(0, Math.min(free.filter((s) => !chosen.has(s)).length, limit - filled)) };
}

const title = (o: OOutfit) => (o.story ? (o.title ?? o.name) : o.name) ?? `Outfit ${o.number}`;
const variantWord = (v?: string | null) => (v === 'hood_up' ? 'hood up' : v === 'hood_down' ? 'hood down' : v ? v.replace(/_/g, ' ') : '');
const SRC: Record<string, string> = {
  both: 'From two finished saves',
  mega: 'From a finished save',
  modded: 'From a community save',
  leonida: 'Built and tested on a PS5',
  game: 'Built from the game’s own outfit',
};

/**
 * Saved outfits (engine outfits.py, 1.56.0): the bundled ready-made outfits (and, with Experimental on, the story
 * looks) with their pieces' pictures and a 3D preview, picked into the character's outfit slots. A pick goes into the
 * first free slot; the game lists 10 saved outfits, so the 11th slot is never filled. A slot in use can be emptied
 * (Remove) or its outfit replaced by one picked for it (Replace with, the edit's `place`). The slot being worn and
 * slots holding a record Save Garage doesn't know are left alone, as the engine leaves them.
 */
export function SavedOutfits({
  who,
  oc,
  limit,
  error,
  draft,
  setDraft,
  thumbs,
  art,
  safe,
}: {
  who: Who;
  oc: OChar | undefined;
  limit: number;
  error?: string;
  draft: TabProps['draft'];
  setDraft: TabProps['setDraft'];
  thumbs: Thumbs | null;
  art: OutfitArt;
  safe: boolean;
}) {
  const cur = draft.outfits[who];
  const pick: Pick = { ids: cur?.ids ?? [], clear: cur?.clear ?? [], place: cur?.place ?? {} };
  const [group, setGroup] = useState('ready');
  const [find, setFind] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  const [show3d, setShow3d] = useState(false);
  const [more, setMore] = useState(36);
  const name = whoName(who);

  const edited = draft.outfitEditor?.[who]?.slots ?? {};
  const plan = useMemo(() => (oc ? planOutfits(oc, limit, pick, edited) : null), [oc, limit, cur, draft.outfitEditor]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!oc || oc.problem)
    return (
      <Section title="Saved outfits">
        <Unavailable
          why={
            error || oc?.problem
              ? 'This save keeps its saved outfits in a way the editor doesn’t recognise, so they’re left alone. Everything else here still works.'
              : null
          }
        />
      </Section>
    );

  const slots = oc.outfitSlots ?? [];
  const byId = new Map(oc.outfits.map((o) => [o.id, o]));
  const clears = new Set(pick.clear);
  const write = (p: Pick) =>
    setDraft((d) => {
      const ids = [...new Set(p.ids)];
      const clear = [...new Set(p.clear)];
      const place = Object.fromEntries(Object.entries(p.place).filter(([id, sl]) => ids.includes(id) && clear.includes(sl)));
      const labels = ids.map((id) => (byId.get(id) ? title(byId.get(id)!) : 'Outfit'));
      return { ...d, outfits: { ...d.outfits, [who]: ids.length || clear.length ? { ids, labels, clear, place } : undefined } };
    });

  const toggle = (o: OOutfit) => {
    if (pick.ids.includes(o.id)) {
      // dropping a replace undoes its Remove too
      const sl = pick.place[o.id];
      const place = { ...pick.place };
      delete place[o.id];
      write({ ids: pick.ids.filter((x) => x !== o.id), clear: sl ? pick.clear.filter((s) => s !== sl) : pick.clear, place });
    } else write({ ...pick, ids: [...pick.ids, o.id] });
    setPreview(o.id);
  };
  const removeSlot = (sl: string) => {
    if (clears.has(sl)) {
      const place = Object.fromEntries(Object.entries(pick.place).filter(([, s]) => s !== sl));
      const ids = pick.ids.filter((id) => pick.place[id] !== sl);
      write({ ids, clear: pick.clear.filter((s) => s !== sl), place });
    } else write({ ...pick, clear: [...pick.clear, sl] });
  };
  const replaceSlot = (sl: string, id: string) => {
    const place = Object.fromEntries(Object.entries(pick.place).filter(([i, s]) => s !== sl && i !== id));
    const ids = pick.ids.filter((x) => pick.place[x] !== sl);
    write({ ids: [...ids.filter((x) => x !== id), id], clear: clears.has(sl) ? pick.clear : [...pick.clear, sl], place: { ...place, [id]: sl } });
    setPreview(id);
  };
  const clearAllPicks = () => write({ ids: [], clear: [], place: {} });

  const number = (sl?: string | null) => slots.find((s) => s.slot === sl)?.number ?? (sl ? slots.findIndex((s) => s.slot === sl) + 1 : 0);
  const occupant = (s: OSlot) => {
    const h = s.has ? byId.get(s.has) : undefined;
    return h ? title(h) : s.labelName ? `${s.labelName}${s.labelName === 'Outfit' ? '' : ' (yours)'}` : s.unknown ? 'Unknown record' : 'Your own outfit';
  };
  const after = new Map<string, string>();
  for (const [id, sl] of plan!.where) after.set(sl, id);
  const usedAfter = slots.filter((s) => after.has(s.slot) || (!s.empty && !clears.has(s.slot))).length;
  const usedNow = slots.filter((s) => !s.empty).length;

  // the outfits offered: the ready-made ones, and the story looks with Experimental on (engine STORY OUTFITS)
  const ready = oc.outfits.filter((o) => !o.story);
  const story = oc.outfits.filter((o) => o.story);
  const needle = find.trim().toLowerCase();
  const list = (group === 'story' ? story : group === 'picked' ? oc.outfits.filter((o) => pick.ids.includes(o.id)) : ready).filter(
    (o) => !needle || `${title(o)} ${o.group ?? ''} ${variantWord(o.variant)}`.toLowerCase().includes(needle),
  );
  const pv = (preview && byId.get(preview)) || (pick.ids.length ? byId.get(pick.ids[pick.ids.length - 1]) : undefined) || list[0];
  const pvSlot = pv ? (plan!.where.get(pv.id) ?? pv.at) : null;
  const notOwnable = (o: OOutfit) => !!oc.itemsProblem && (o.garments ?? []).some((g) => g.catalog);
  const look = (o: OOutfit) => ({
    art: outfitArtFor(art, { id: o.id, who, slot: o.at ?? undefined, slotNum: o.at ? number(o.at) : undefined, name: o.name }),
    pics: thumbs ? (o.garments ?? []).map((g) => thumbs.url(who, g.id)).filter((u): u is string => !!u) : [],
  });
  const replaceable = oc.outfits.filter((o) => (!o.story || !safe) && o.state !== 'has' && !notOwnable(o));

  return (
    <Section
      title="Saved outfits"
      note={`Ready-made outfits, each added into one of ${name}’s free outfit slots and ready to wear from the wardrobe. The game shows ${limit} saved outfits, so at most ${limit} slots are filled.`}
      action={
        pick.ids.length || pick.clear.length ? (
          <Button variant="ghost" size="sm" onClick={clearAllPicks}>
            <Undo2 className="size-3.5" />
            Undo outfit changes
          </Button>
        ) : undefined
      }
    >
      <div className="@container">
      <div className="grid items-start gap-5 @4xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="@container flex min-w-0 flex-col gap-4">
          {/* the 11 outfit slots as the edited save will have them */}
          {slots.length > 0 && (
            <div className="flex flex-col gap-3 rounded-xl border border-line bg-tint/[0.02] p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-[14px] font-medium">
                  {name}’s outfit slots{' '}
                  <span className="tabular font-normal text-muted-foreground">
                    · {usedNow} of {limit} shown in the game
                    {usedAfter !== usedNow && <span className="text-primary"> → {usedAfter} after your changes</span>}
                  </span>
                </span>
                <span className={cn('tabular text-[12.5px]', plan!.freeLeft ? 'text-muted-foreground' : 'text-warn')}>
                  {plan!.freeLeft ? `Room for ${plan!.freeLeft} more` : 'No room left: remove or replace one'}
                </span>
              </div>
              <ol className="grid grid-cols-1 gap-1.5 @xl:grid-cols-2 @4xl:grid-cols-3">
                {slots.map((s, i) => {
                  const n = s.number ?? i + 1;
                  const adding = after.get(s.slot);
                  const cleared = clears.has(s.slot) && !s.empty;
                  const fixed = s.worn || s.unknown;
                  if (s.slot in edited)
                    return (
                      <SlotRow
                        key={s.slot}
                        n={n}
                        tone={edited[s.slot] ? 'used' : 'empty'}
                        main={
                          <>
                            <span className="truncate">{edited[s.slot] ? 'Your edited outfit' : 'Empty'}</span>
                            <span className="truncate text-[11px] text-primary">Changed in the Outfit editor</span>
                          </>
                        }
                        actions={null}
                      />
                    );
                  return (
                    <SlotRow
                      key={s.slot}
                      n={n}
                      tone={adding ? 'add' : cleared ? 'clear' : s.empty ? 'empty' : 'used'}
                      main={
                        adding ? (
                          <>
                            <span className="truncate font-medium text-select">{s.empty ? 'Adding' : 'Replaced by'}: {title(byId.get(adding)!)}</span>
                            {!s.empty && <span className="truncate text-[11px] text-muted-foreground line-through">{occupant(s)}</span>}
                          </>
                        ) : cleared ? (
                          <>
                            <span className="truncate text-muted-foreground line-through">{occupant(s)}</span>
                            <span className="text-[11px] text-warn">Emptied</span>
                          </>
                        ) : s.empty ? (
                          <span className="truncate text-muted-foreground">
                            {s.listed === false ? 'Not shown in the game' : s.leftover ? 'Free (an emptied outfit)' : 'Empty'}
                          </span>
                        ) : (
                          <>
                            <span className="truncate">{occupant(s)}</span>
                            {(s.worn || s.unknown || s.listed === false) && (
                              <span className="truncate text-[11px] text-muted-foreground">
                                {s.worn ? 'Being worn: left as it is' : s.unknown ? 'A record Save Garage doesn’t know' : 'Slot 6: the game doesn’t show it'}
                              </span>
                            )}
                          </>
                        )
                      }
                      actions={
                        s.empty && !cleared ? null : s.worn ? (
                          <Explain why="This outfit is what the character is wearing in this save, so it’s never removed or replaced: the game would bring it back. Wear something else in the game and save there to free it.">
                            <Lock className="size-3.5 text-muted-foreground" />
                          </Explain>
                        ) : (
                          <>
                            {!s.unknown && s.listed !== false && !adding && !cleared && (
                              <ReplaceMenu
                                options={replaceable}
                                label={(o) => title(o) + (variantWord(o.variant) ? ` (${variantWord(o.variant)})` : '')}
                                onPick={(id) => replaceSlot(s.slot, id)}
                                n={n}
                              />
                            )}
                            <button
                              type="button"
                              onClick={() => removeSlot(s.slot)}
                              aria-label={cleared || adding ? `Keep ${occupant(s)} in slot ${n}` : `Remove ${occupant(s)} from slot ${n}`}
                              className="shrink-0 rounded-md px-1.5 py-0.5 text-[11.5px] text-muted-foreground hover:bg-tint/[0.07] hover:text-foreground"
                            >
                              {cleared || adding ? 'Undo' : 'Remove'}
                            </button>
                          </>
                        )
                      }
                      dimmed={!!fixed && !cleared}
                    />
                  );
                })}
              </ol>
              {oc.over && <Why tone="warn">{name} has more than {limit} outfit slots filled already, so the game may not show one of them.</Why>}
              {clears.size > 0 && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <Why tone="warn">
                    {clears.size === 1 ? '1 outfit slot is' : `${clears.size} outfit slots are`} emptied in the edited save. The outfits there are gone from it; your
                    backup keeps them.
                  </Why>
                  <Explain why="Emptying a slot writes the game’s own empty record. Filling slots after emptying them was tested on a PS5 (ten outfits, slot 6 left empty).">
                    <Tag tone="ok">Tested on a PS5</Tag>
                  </Explain>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Chips
              label="Outfits"
              value={group}
              onChange={(g) => {
                setGroup(g);
                setMore(36);
              }}
              options={[
                { value: 'ready', label: 'Ready-made', count: ready.length },
                ...(!safe && story.length ? [{ value: 'story', label: 'Story looks', count: story.length }] : []),
                ...(pick.ids.length ? [{ value: 'picked', label: 'Picked', count: pick.ids.length }] : []),
              ]}
            />
            <SearchBox value={find} onChange={setFind} placeholder="Search outfits" />
          </div>
          {group === 'story' && (
            <Why tone="warn">
              Story looks are the game’s own outfits of each mission, written the way the PS5-tested game outfits are. None has been tested on a PS5 yet. Hair isn’t
              included.
            </Why>
          )}
          {safe && story.length > 0 && (
            <p className="text-[12px] text-muted-foreground">
              {story.length} story looks (the game’s own outfit of each mission) are under Experimental features at the top.
            </p>
          )}

          <ul className="grid grid-cols-1 items-start gap-2 @2xl:grid-cols-2">
            {list.slice(0, more).map((o) => {
              const on = pick.ids.includes(o.id);
              const st = plan!.state.get(o.id);
              const sl = plan!.where.get(o.id);
              const blocked = notOwnable(o);
              const status = blocked
                ? 'Can’t be added: the inventory can’t be read'
                : o.state === 'has' && !on
                  ? `Already in slot ${number(o.at)}`
                  : on
                    ? st === 'add'
                      ? pick.place[o.id]
                        ? `Replaces slot ${number(sl)}`
                        : `Goes into slot ${number(sl)}`
                      : st === 'has'
                        ? `Already in slot ${number(o.at)}`
                        : 'No room: remove or replace a slot above'
                    : plan!.freeLeft > 0
                      ? `Fits in slot ${number(firstFree(oc, plan!, pick))}`
                      : 'No free slot: replace one above';
              const tone = blocked || (on && st === 'full') ? 'warn' : on ? 'on' : o.state === 'has' ? 'has' : 'off';
              return (
                <OutfitCard
                  key={o.id}
                  o={o}
                  name={title(o)}
                  variant={variantWord(o.variant)}
                  status={status}
                  tone={tone}
                  look={look(o)}
                  active={pv?.id === o.id}
                  onToggle={blocked || (o.state === 'has' && !on) || (!on && plan!.freeLeft === 0) ? undefined : () => toggle(o)}
                  onPreview={() => {
                    setPreview(o.id);
                    setShow3d(true);
                  }}
                />
              );
            })}
          </ul>
          {list.length > more && (
            <Button variant="ghost" size="sm" className="self-start" onClick={() => setMore((m) => m + 36)}>
              Show more ({list.length - more} left)
            </Button>
          )}
          {!list.length && <p className="text-[13px] text-muted-foreground">{needle ? 'No outfit matches that search.' : 'Nothing here.'}</p>}
          <p className="text-[12px] leading-relaxed text-muted-foreground">
            Pictures are Save Garage’s renders of each piece. Pieces that are wardrobe clothing {name} doesn’t have are added to the wardrobe too; costume pieces
            can’t be owned, so the outfit holds them as the game does. Your car’s trunk and the wardrobe show these same outfit slots.
          </p>
        </div>

        {/* the preview: the outfit picked last (or looked at), on the character in 3D */}
        <aside className="order-first flex flex-col gap-3 @4xl:sticky @4xl:top-4 @4xl:order-none">
          {pv ? (
            <>
              <div className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 truncate font-heading text-[15px] font-semibold">{title(pv)}</span>
                {pvSlot && <span className="tabular shrink-0 text-[12px] text-muted-foreground">slot {number(pvSlot)}</span>}
              </div>
              <div className="grid items-start gap-3 @lg:grid-cols-[260px_minmax(0,1fr)] @4xl:grid-cols-1">
                {show3d ? (
                  <Outfit3D who={who} ids={(pv.garments ?? []).map((g) => g.id)} look={pv.gameOutfit} title={title(pv)} />
                ) : (
                  <button
                    type="button"
                    onClick={() => setShow3d(true)}
                    className="group relative grid aspect-[4/5] w-full place-items-center overflow-hidden rounded-xl border border-line bg-[radial-gradient(120%_90%_at_50%_20%,#3a3550_0%,#1b1828_70%)]"
                  >
                    <span className="grid grid-cols-3 gap-1.5 p-6 opacity-90">
                      {look(pv)
                        .pics.slice(0, 9)
                        .map((u) => (
                          <span key={u} className="thumb-bg grid size-20 place-items-center overflow-hidden rounded-lg">
                            <Thumb src={u} alt="" className="size-20" />
                          </span>
                        ))}
                    </span>
                    <span className="absolute bottom-3 flex items-center gap-2 rounded-full bg-black/60 px-3.5 py-1.5 text-[13px] text-white group-hover:bg-black/75">
                      <Box className="size-4" /> Show {name} in 3D
                    </span>
                  </button>
                )}
                <PieceList o={pv} who={who} thumbs={thumbs} />
              </div>
            </>
          ) : (
            <p className="text-[13px] text-muted-foreground">Pick an outfit to see it here.</p>
          )}
        </aside>
      </div>
      </div>
    </Section>
  );
}

/** The slot an unplaced pick would take next. */
function firstFree(c: OChar, plan: ReturnType<typeof planOutfits>, p: Pick) {
  const chosen = new Set([...Object.values(p.place), ...plan.where.values()]);
  const clear = new Set(p.clear);
  return (c.outfitSlots ?? []).find((s) => (s.empty || clear.has(s.slot)) && s.listed !== false && !s.unknown && !chosen.has(s.slot))?.slot ?? null;
}

function SlotRow({ n, tone, main, actions, dimmed }: { n: number; tone: 'add' | 'clear' | 'empty' | 'used'; main: ReactNode; actions: ReactNode; dimmed?: boolean }) {
  return (
    <li
      className={cn(
        'flex min-h-11 items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[12.5px]',
        tone === 'add' ? 'border-select/60 bg-select-soft' : tone === 'clear' ? 'border-warn/40 bg-warn-soft' : tone === 'empty' ? 'border-dashed border-line' : 'border-line bg-surface',
        dimmed && 'opacity-75',
      )}
    >
      <span className="tabular w-4 shrink-0 text-[11px] text-muted-foreground">{n}</span>
      <span className="flex min-w-0 flex-1 flex-col leading-tight">{main}</span>
      {actions}
    </li>
  );
}

function ReplaceMenu({ options, label, onPick, n }: { options: OOutfit[]; label: (o: OOutfit) => string; onPick: (id: string) => void; n: number }) {
  if (!options.length) return null;
  return (
    <label className="relative shrink-0" title={`Replace the outfit in slot ${n}`}>
      <span className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] text-muted-foreground hover:bg-tint/[0.07] hover:text-foreground">
        <Replace className="size-3" /> Replace
      </span>
      <select
        aria-label={`Replace the outfit in slot ${n} with`}
        value=""
        onChange={(e) => e.target.value && onPick(e.target.value)}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        <option value="">Replace with…</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {label(o)}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Pieces shown as pictures under an outfit's name, at most this many (then "+n"). */
const STRIP = 6;

function OutfitCard({
  o,
  name,
  variant,
  status,
  tone,
  look,
  active,
  onToggle,
  onPreview,
}: {
  o: OOutfit;
  name: string;
  variant: string;
  status: string;
  tone: 'on' | 'has' | 'off' | 'warn';
  look: { art: string | null; pics: string[] };
  active: boolean;
  onToggle?: () => void;
  onPreview: () => void;
}) {
  const picked = tone === 'on' || (tone === 'warn' && !!onToggle);
  const icon = (
    <span
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-full',
        tone === 'on' ? 'bg-primary/20 text-primary' : tone === 'warn' ? 'bg-warn-soft text-warn' : tone === 'has' ? 'bg-ok-soft text-ok' : 'bg-tint/[0.06] text-muted-foreground',
      )}
    >
      {tone === 'has' || tone === 'on' ? <Check className="size-4" strokeWidth={2.5} /> : <Shirt className="size-4" strokeWidth={1.75} />}
    </span>
  );
  const more = look.pics.length - STRIP;
  return (
    <li className="flex">
      <div
        className={cn(
          'flex w-full flex-col gap-2.5 rounded-xl border p-3 transition-colors',
          tone === 'on' ? 'border-select bg-select-soft' : tone === 'warn' ? 'border-warn/50 bg-warn-soft' : 'border-line bg-surface',
          active && tone !== 'on' && 'border-line-strong',
        )}
      >
        <div className="flex items-start gap-3">
          {look.art ? (
            <span className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-tint/[0.05]">
              <Thumb src={look.art} alt="" className="size-14 object-cover" fallback={<span className="grid size-14 place-items-center">{icon}</span>} />
            </span>
          ) : (
            icon
          )}
          <button type="button" disabled={!onToggle} aria-pressed={picked} onClick={onToggle} className="flex min-w-0 flex-1 flex-col text-left disabled:cursor-default">
            <span className="truncate text-[14px] font-medium">
              {name}
              {variant && <span className="font-normal text-muted-foreground"> · {variant}</span>}
            </span>
            <span className={cn('text-[12px]', tone === 'warn' ? 'text-warn' : tone === 'has' ? 'text-ok' : tone === 'on' ? 'text-select' : 'text-muted-foreground')}>{status}</span>
          </button>
          <button
            type="button"
            onClick={onPreview}
            aria-label={`Preview ${name}`}
            title="Preview in 3D"
            className={cn('grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-tint/[0.07] hover:text-foreground', active && 'bg-tint/[0.07] text-foreground')}
          >
            <Eye className="size-4" />
          </button>
          {onToggle && (
            <button
              type="button"
              onClick={onToggle}
              aria-label={picked ? `Don’t add ${name}` : `Add ${name}`}
              className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-tint/[0.07] hover:text-foreground"
            >
              {picked ? <Check className="size-4 text-select" strokeWidth={2.5} /> : <Plus className="size-4" />}
            </button>
          )}
        </div>
        {look.pics.length > 0 && (
          <button type="button" onClick={onPreview} className="flex items-center gap-1" aria-label={`Preview ${name}`} tabIndex={-1}>
            {look.pics.slice(0, STRIP).map((u) => (
              <span key={u} className="thumb-bg grid size-11 shrink-0 place-items-center overflow-hidden rounded-md">
                <Thumb src={u} alt="" className="size-11" />
              </span>
            ))}
            {more > 0 && <span className="tabular grid h-11 shrink-0 place-items-center px-1.5 text-[12px] text-muted-foreground">+{more}</span>}
          </button>
        )}
        <div className="flex flex-wrap items-center gap-1.5">
          {o.tested ? (
            <Explain why={o.notes?.length ? `Tested on a PS5: ${o.notes.join('; ')}.` : 'Tested on a PS5: listed in the game and wearable.'}>
              <Tag tone="ok">Tested on a PS5</Tag>
            </Explain>
          ) : (
            <Explain why={SRC[o.src ?? ''] ? `${SRC[o.src ?? '']}. Not tried on a PS5 yet.` : 'Not tried on a PS5 yet.'}>
              <Tag tone="warn">
                <FlaskConical className="size-3" /> Not tested on a PS5
              </Tag>
            </Explain>
          )}
          {o.story && o.group && <Tag>{o.group}</Tag>}
          {!!o.trunkPieces?.length && (
            <Explain why="Some of its pieces are taken off when it’s worn from Saved Outfits; a car trunk keeps them.">
              <Tag>Trunk pieces</Tag>
            </Explain>
          )}
        </div>
        {!!o.notes?.length && o.tested && <p className="text-[11.5px] leading-snug text-muted-foreground">{o.notes.join(' · ')}</p>}
      </div>
    </li>
  );
}

/** The outfit's pieces with their pictures and names, under the preview. */
function PieceList({ o, who, thumbs }: { o: OOutfit; who: Who; thumbs: Thumbs | null }) {
  const gs = o.garments ?? [];
  if (!gs.length) return <p className="text-[12px] text-muted-foreground">No garments: an outfit with nothing on.</p>;
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[12px] text-muted-foreground">{gs.length} pieces</span>
      <ul className="grid grid-cols-4 gap-1.5">
        {gs.map((g) => {
          const u = thumbs?.url(who, g.id) ?? null;
          return (
            <li key={g.id} title={g.n ? g.n : `Piece ${g.id.toUpperCase()}${g.catalog ? (g.owned ? ' · in the wardrobe' : ' · added to the wardrobe') : ' · costume piece'}`}>
              <span className="thumb-bg grid aspect-square w-full place-items-center overflow-hidden rounded-md">
                <Thumb src={u} alt="" className="size-full" fallback={<Shirt className="size-4 text-white/60" strokeWidth={1.5} />} />
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
