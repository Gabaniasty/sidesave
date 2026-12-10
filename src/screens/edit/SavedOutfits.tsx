import { Box, Check, FlaskConical, Lock, Plus, Replace, Shirt, Sparkles, Undo2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Dialog } from 'radix-ui';
import { useMemo, useState, type ReactNode } from 'react';
import { Outfit3D } from '../../components/Outfit3D';
import { Thumb } from '../../components/Thumb';
import { Button, Tag } from '../../components/ui';
import { Chip } from '../../kit/Page';
import { pop, rise, stagger } from '../../kit/motion';
import { cn } from '../../lib/cn';
import type { Who } from '../../lib/draft';
import { whoName } from '../../lib/draft';
import { outfitArtFor, type OutfitArt, type Thumbs } from '../../lib/thumbs';
import { Chips, Explain, Group, List, NowAfter, QuickCard, SearchBox, Unavailable, Why, type TabProps } from './common';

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
/** Outfits shown before "Show more". */
const PAGE = 24;

/**
 * The one Add / Added button of the wardrobe's rows and cards: a white pill to add, a soft blue one with a tick once
 * added (pressing it again takes the pick back). The icon pops when it changes.
 */
export function AddButton({ on, onClick, disabled, label, className }: { on: boolean; onClick: () => void; disabled?: boolean; label: string; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-medium whitespace-nowrap transition-[background-color,border-color,color,opacity] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40',
        on ? 'border border-transparent bg-select-soft text-select hover:bg-select-soft/70' : 'border border-line-strong bg-panel text-foreground shadow-[0_1px_2px_rgb(16_24_40/0.05)] hover:bg-subtle',
        className,
      )}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={on ? 'on' : 'off'} variants={pop} initial="initial" animate="enter" exit="exit" className="grid place-items-center">
          {on ? <Check className="size-4" strokeWidth={2.5} /> : <Plus className="size-4" />}
        </motion.span>
      </AnimatePresence>
      {on ? 'Added' : 'Add'}
    </button>
  );
}

/**
 * Saved outfits (engine outfits.py, 1.56.0): the bundled ready-made outfits (and, with Experimental on, the story
 * looks) with their pieces' pictures and a 3D preview, picked into the character's outfit slots. A pick goes into the
 * first free slot; the game lists 10 saved outfits, so the 11th slot is never filled. A slot in use can be emptied
 * (Remove) or its outfit replaced by one picked for it (Replace with, the edit's `place`). The slot being worn and
 * slots holding a record Save Garage doesn't know are left alone, as the engine leaves them.
 *
 * `part`: `pick` is the gallery of outfits to add; `quick` the Wardrobe's one-click pick that fills the free slots with
 * ready-made outfits (the same picks the gallery's Add makes); `slots` the character's slots, to empty or replace.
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
  part = 'pick',
}: {
  part?: 'pick' | 'slots' | 'quick';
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
  const [more, setMore] = useState(PAGE);
  const name = whoName(who);

  const edited = draft.outfitEditor?.[who]?.slots ?? {};
  const plan = useMemo(() => (oc ? planOutfits(oc, limit, pick, edited) : null), [oc, limit, cur, draft.outfitEditor]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!oc || oc.problem)
    return part !== 'pick' ? null : (
      <Group title="Ready-made outfits">
        <Unavailable
          why={
            error || oc?.problem
              ? 'This save keeps its saved outfits in a way the editor doesn’t recognise, so they’re left alone. Everything else here still works.'
              : null
          }
        />
      </Group>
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
  const notOwnable = (o: OOutfit) => !!oc.itemsProblem && (o.garments ?? []).some((g) => g.catalog);
  const replaceable = oc.outfits.filter((o) => (!o.story || !safe) && o.state !== 'has' && !notOwnable(o));

  // ── The Wardrobe's quick pick: fill the free slots with ready-made outfits, tested ones first, the gallery's own picks.
  if (part === 'quick') {
    const loose = pick.ids.filter((id) => !pick.place[id]);
    const on = loose.length > 0;
    const fits = ready.filter((o) => o.state !== 'has' && !notOwnable(o) && !pick.ids.includes(o.id));
    const fill = [...fits.filter((o) => o.tested), ...fits.filter((o) => !o.tested)].slice(0, plan!.freeLeft);
    const fillNow = () => write({ ...pick, ids: [...pick.ids, ...fill.map((o) => o.id)] });
    // taking it back drops the outfits added into free slots; a Replace picked under More options stays
    const takeBack = () => write({ ...pick, ids: pick.ids.filter((id) => pick.place[id]) });
    const n = on ? loose.length : fill.length;
    return (
      <QuickCard
        icon={Sparkles}
        title={on ? `${n} ready-made ${n === 1 ? 'outfit' : 'outfits'} added` : fill.length ? `Add ${n} ready-made ${n === 1 ? 'outfit' : 'outfits'}` : 'Add ready-made outfits'}
        now={`${usedNow} of ${limit} outfit slots`}
        after={`${usedAfter} of ${limit}`}
        note={on ? `Each one is ready to wear from ${name}’s wardrobe.` : `Fills ${name}’s free outfit slots, outfits tested on a PS5 first.`}
        on={on}
        onToggle={on ? takeBack : fillNow}
        disabled={!on && fill.length === 0}
        why={plan!.freeLeft === 0 ? 'No free outfit slot. Empty or replace one under More options.' : `${name} already has every ready-made outfit.`}
      />
    );
  }

  const undoAction =
    pick.ids.length || pick.clear.length ? (
      <Button variant="ghost" size="sm" onClick={clearAllPicks}>
        <Undo2 className="size-3.5" />
        Undo outfit changes
      </Button>
    ) : undefined;

  // ── The character's outfit slots as the edited save will have them: empty one, or replace what's in it.
  if (part === 'slots')
    return slots.length ? (
      <Group title={`${name}’s outfit slots`} note={`Empty a slot, or replace what’s in it with a ready-made outfit. The game shows ${limit} saved outfits.`} action={undoAction}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <NowAfter now={`${usedNow} of ${limit} shown in the game`} after={usedAfter !== usedNow ? `${usedAfter} of ${limit}` : undefined} />
          <span className={cn('tabular text-[13px]', plan!.freeLeft ? 'text-muted-foreground' : 'text-warn')}>
            {plan!.freeLeft ? `Room for ${plan!.freeLeft} more` : 'No room left: remove or replace one'}
          </span>
        </div>
        <List>
          {slots.map((s, i) => {
            const n = s.number ?? i + 1;
            const adding = after.get(s.slot);
            const cleared = clears.has(s.slot) && !s.empty;
            const fixed = s.worn || s.unknown;
            if (s.slot in edited)
              return (
                <SlotRow key={s.slot} n={n} tone={edited[s.slot] ? 'used' : 'empty'} title={edited[s.slot] ? 'Your edited outfit' : 'Empty'} note={<span className="text-select">Changed in the Outfit editor</span>} />
              );
            return (
              <SlotRow
                key={s.slot}
                n={n}
                tone={adding ? 'add' : cleared ? 'clear' : s.empty ? 'empty' : 'used'}
                dimmed={!!fixed && !cleared}
                title={
                  adding ? (
                    <span className="text-select">
                      {s.empty ? 'Adding' : 'Replaced by'}: {title(byId.get(adding)!)}
                    </span>
                  ) : cleared ? (
                    <span className="text-muted-foreground line-through">{occupant(s)}</span>
                  ) : s.empty ? (
                    <span className="text-muted-foreground">{s.listed === false ? 'Not shown in the game' : s.leftover ? 'Free (an emptied outfit)' : 'Empty'}</span>
                  ) : (
                    occupant(s)
                  )
                }
                note={
                  adding && !s.empty ? (
                    <span className="line-through">{occupant(s)}</span>
                  ) : cleared ? (
                    <span className="text-warn">Emptied</span>
                  ) : !s.empty && (s.worn || s.unknown || s.listed === false) ? (
                    s.worn ? 'Being worn: left as it is' : s.unknown ? 'A record Save Garage doesn’t know' : 'Slot 6: the game doesn’t show it'
                  ) : undefined
                }
                actions={
                  s.empty && !cleared ? null : s.worn ? (
                    <Explain why="This outfit is what the character is wearing in this save, so it’s never removed or replaced: the game would bring it back. Wear something else in the game and save there to free it.">
                      <span className="grid size-9 place-items-center text-muted-foreground">
                        <Lock className="size-4" />
                      </span>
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
                      <Button
                        variant={cleared || adding ? 'ghost' : 'secondary'}
                        size="sm"
                        onClick={() => removeSlot(s.slot)}
                        aria-label={cleared || adding ? `Keep ${occupant(s)} in slot ${n}` : `Remove ${occupant(s)} from slot ${n}`}
                      >
                        {cleared || adding ? <Undo2 className="size-3.5" /> : <X className="size-3.5" />}
                        {cleared || adding ? 'Undo' : 'Remove'}
                      </Button>
                    </>
                  )
                }
              />
            );
          })}
        </List>
        {oc.over && <Why tone="warn">{name} has more than {limit} outfit slots filled already, so the game may not show one of them.</Why>}
        {clears.size > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Why tone="warn">
              {clears.size === 1 ? '1 outfit slot is' : `${clears.size} outfit slots are`} emptied in the edited save. The outfits there are gone from it; your backup keeps
              them.
            </Why>
            <Explain why="Emptying a slot writes the game’s own empty record. Filling slots after emptying them was tested on a PS5 (ten outfits, slot 6 left empty).">
              <Tag tone="ok">Tested on a PS5</Tag>
            </Explain>
          </div>
        )}
      </Group>
    ) : null;

  // ── The gallery: big pictures, the name, what adding it does, Add / Added.
  const needle = find.trim().toLowerCase();
  const list = (group === 'story' ? story : group === 'picked' ? oc.outfits.filter((o) => pick.ids.includes(o.id)) : ready).filter(
    (o) => !needle || `${title(o)} ${o.group ?? ''} ${variantWord(o.variant)}`.toLowerCase().includes(needle),
  );
  const pv = (preview && byId.get(preview)) || undefined;
  const look = (o: OOutfit) => ({
    art: outfitArtFor(art, { id: o.id, who, slot: o.at ?? undefined, slotNum: o.at ? number(o.at) : undefined, name: o.name }),
    pics: thumbs ? (o.garments ?? []).map((g) => thumbs.url(who, g.id)).filter((u): u is string => !!u) : [],
  });
  /** What adding an outfit does, in words, and whether it can be picked. */
  const stateOf = (o: OOutfit) => {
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
              : 'No room: empty or replace a slot under More options'
          : plan!.freeLeft > 0
            ? `Fits in slot ${number(firstFree(oc, plan!, pick))}`
            : 'No free slot: replace one under More options';
    const tone: 'on' | 'has' | 'off' | 'warn' = blocked || (on && st === 'full') ? 'warn' : on ? 'on' : o.state === 'has' ? 'has' : 'off';
    const onToggle = blocked || (o.state === 'has' && !on) || (!on && plan!.freeLeft === 0) ? undefined : () => toggle(o);
    return { on, status, tone, onToggle };
  };
  const pvState = pv ? stateOf(pv) : null;

  return (
    <Group
      title="Ready-made outfits"
      count={ready.length}
      note={`Each one goes into one of ${name}’s free outfit slots, ready to wear from the wardrobe.`}
      action={
        <Chip tone={plan!.freeLeft ? 'select' : 'warn'} className="h-7 px-2.5 text-[13px]">
          {plan!.freeLeft ? `Room for ${plan!.freeLeft} more` : 'No room left: empty or replace a slot under More options'}
        </Chip>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Chips
            label="Outfits"
            value={group}
            onChange={(g) => {
              setGroup(g);
              setMore(PAGE);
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
          <p className="text-[13px] text-muted-foreground">{story.length} story looks (the game’s own outfit of each mission) are under Experimental features at the top.</p>
        )}

        <motion.ul key={group} variants={stagger(0.03)} initial="initial" animate="enter" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.slice(0, more).map((o) => {
            const s = stateOf(o);
            return (
              <OutfitCard
                key={o.id}
                o={o}
                name={title(o)}
                variant={variantWord(o.variant)}
                status={s.status}
                tone={s.tone}
                on={s.on}
                look={look(o)}
                onToggle={s.onToggle}
                onPreview={() => {
                  setPreview(o.id);
                  setShow3d(true);
                }}
              />
            );
          })}
        </motion.ul>
        {list.length > more && (
          <Button variant="secondary" size="sm" className="self-center" onClick={() => setMore((m) => m + PAGE)}>
            Show more outfits ({list.length - more} left)
          </Button>
        )}
        {!list.length && <p className="text-[14px] text-muted-foreground">{needle ? 'No outfit matches that search.' : 'Nothing here.'}</p>}
        <p className="max-w-[880px] text-[13px] leading-relaxed text-muted-foreground">
          Pictures are Save Garage’s renders of each piece. Pieces that are wardrobe clothing {name} doesn’t have are added to the wardrobe too; costume pieces can’t be
          owned, so the outfit holds them as the game does. Your car’s trunk and the wardrobe show these same outfit slots.
        </p>
      </div>

      {/* the 3D preview: the outfit looked at, on the character, with its pieces */}
      <Dialog.Root open={show3d && !!pv} onOpenChange={(o) => !o && setShow3d(false)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-[rgb(16_24_40/0.35)] backdrop-blur-[2px] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed top-1/2 left-1/2 z-50 flex max-h-[92vh] w-[min(940px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 flex-col gap-5 overflow-y-auto rounded-[22px] border border-line bg-panel p-6 shadow-[var(--lift-2)] outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
          >
            {pv && pvState && (
              <>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 flex-col gap-1">
                    <Dialog.Title className="text-[20px] font-semibold tracking-[-0.02em]">
                      {title(pv)}
                      {variantWord(pv.variant) && <span className="font-normal text-muted-foreground"> · {variantWord(pv.variant)}</span>}
                    </Dialog.Title>
                    <span className={cn('text-[14px]', TONE_TEXT[pvState.tone])}>{pvState.status}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {pvState.onToggle && <AddButton on={pvState.on} onClick={pvState.onToggle} label={pvState.on ? `Don’t add ${title(pv)}` : `Add ${title(pv)}`} />}
                    <Dialog.Close asChild>
                      <Button variant="ghost" size="sm" aria-label="Close" className="size-9 px-0">
                        <X className="size-4" />
                      </Button>
                    </Dialog.Close>
                  </div>
                </div>
                <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_300px]">
                  <Outfit3D who={who} ids={(pv.garments ?? []).map((g) => g.id)} look={pv.gameOutfit} title={title(pv)} />
                  <PieceList o={pv} who={who} thumbs={thumbs} />
                </div>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </Group>
  );
}

const TONE_TEXT: Record<'on' | 'has' | 'off' | 'warn', string> = { on: 'text-select', has: 'text-ok', off: 'text-muted-foreground', warn: 'text-warn' };

/** The slot an unplaced pick would take next. */
function firstFree(c: OChar, plan: ReturnType<typeof planOutfits>, p: Pick) {
  const chosen = new Set([...Object.values(p.place), ...plan.where.values()]);
  const clear = new Set(p.clear);
  return (c.outfitSlots ?? []).find((s) => (s.empty || clear.has(s.slot)) && s.listed !== false && !s.unknown && !chosen.has(s.slot))?.slot ?? null;
}

function SlotRow({ n, tone, title, note, actions, dimmed }: { n: number; tone: 'add' | 'clear' | 'empty' | 'used'; title: ReactNode; note?: ReactNode; actions?: ReactNode; dimmed?: boolean }) {
  return (
    <div className={cn('flex items-center gap-4 border-b border-line px-5 py-3.5 transition-colors duration-300 last:border-b-0', tone === 'add' ? 'bg-select-soft/50' : tone === 'clear' && 'bg-warn-soft/60')}>
      <span
        className={cn(
          'tabular grid size-10 shrink-0 place-items-center rounded-xl border text-[14px] font-medium',
          tone === 'add' ? 'border-transparent bg-select-soft text-select' : tone === 'empty' ? 'border-dashed border-line-strong text-faint' : 'border-line bg-subtle text-muted-foreground',
        )}
      >
        {n}
      </span>
      <span className={cn('flex min-w-0 flex-1 flex-col gap-0.5', dimmed && 'opacity-75')}>
        <span className="truncate text-[15px] font-medium">{title}</span>
        {note && <span className="truncate text-[13px] text-muted-foreground">{note}</span>}
      </span>
      {actions && <span className="flex shrink-0 items-center gap-2">{actions}</span>}
    </div>
  );
}

function ReplaceMenu({ options, label, onPick, n }: { options: OOutfit[]; label: (o: OOutfit) => string; onPick: (id: string) => void; n: number }) {
  if (!options.length) return null;
  return (
    <label className="relative shrink-0" title={`Replace the outfit in slot ${n}`}>
      <span className="inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-tint/[0.06] hover:text-foreground">
        <Replace className="size-3.5" /> Replace
      </span>
      <select aria-label={`Replace the outfit in slot ${n} with`} value="" onChange={(e) => e.target.value && onPick(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0">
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

/** One big picture card of the gallery: the outfit's art (or its pieces), its name, what adding it does, Add / Added. */
function OutfitCard({
  o,
  name,
  variant,
  status,
  tone,
  on,
  look,
  onToggle,
  onPreview,
}: {
  o: OOutfit;
  name: string;
  variant: string;
  status: string;
  tone: 'on' | 'has' | 'off' | 'warn';
  on: boolean;
  look: { art: string | null; pics: string[] };
  onToggle?: () => void;
  onPreview: () => void;
}) {
  const collage = look.pics.length ? (
    <span className="thumb-bg grid size-full grid-cols-3 content-center gap-1 p-4">
      {look.pics.slice(0, 6).map((u) => (
        <Thumb key={u} src={u} alt="" className="aspect-square w-full" />
      ))}
    </span>
  ) : (
    <span className="thumb-bg grid size-full place-items-center">
      <Shirt className="size-10 text-white/60" strokeWidth={1.25} />
    </span>
  );
  return (
    <motion.li variants={rise} className="flex">
      <div
        className={cn(
          'flex w-full flex-col overflow-hidden rounded-2xl border bg-panel transition-[border-color,box-shadow,transform] duration-300',
          tone === 'on'
            ? 'border-primary ring-4 ring-select-soft'
            : tone === 'warn'
              ? 'border-warn/40'
              : 'border-line shadow-[var(--glass-shadow)] hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[var(--lift-2)]',
        )}
      >
        <button type="button" onClick={onPreview} aria-label={`See ${name} in 3D`} className="group relative block aspect-[4/3] w-full overflow-hidden bg-subtle outline-none">
          {look.art ? <Thumb src={look.art} alt="" className="size-full object-cover" fallback={collage} /> : collage}
          <span className="absolute right-3 bottom-3 flex items-center gap-1.5 rounded-full bg-panel/95 px-3 py-1.5 text-[13px] font-medium text-foreground opacity-0 shadow-[var(--lift-2)] transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100">
            <Box className="size-4" strokeWidth={1.75} /> See in 3D
          </span>
          {tone === 'has' && (
            <span className="absolute top-3 left-3">
              <Chip tone="ok" icon={Check} className="bg-panel/95">
                In the wardrobe
              </Chip>
            </span>
          )}
        </button>
        <div className="flex flex-1 flex-col gap-2 p-4">
          <span className="text-[15.5px] leading-snug font-semibold tracking-[-0.01em]">
            {name}
            {variant && <span className="font-normal text-muted-foreground"> · {variant}</span>}
          </span>
          <span className={cn('text-[13px] leading-snug', TONE_TEXT[tone])}>{status}</span>
          {!!o.notes?.length && o.tested && <p className="text-[12.5px] leading-snug text-muted-foreground">{o.notes.join(' · ')}</p>}
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
            <span className="flex flex-wrap items-center gap-1.5">
              {o.tested ? (
                <Explain why={o.notes?.length ? `Tested on a PS5: ${o.notes.join('; ')}.` : 'Tested on a PS5: listed in the game and wearable.'}>
                  <Tag tone="ok">Tested on a PS5</Tag>
                </Explain>
              ) : (
                <Explain why={SRC[o.src ?? ''] ? `${SRC[o.src ?? '']}. Not tried on a PS5 yet.` : 'Not tried on a PS5 yet.'}>
                  <Tag tone="warn">
                    <FlaskConical className="size-3" /> Not tested
                  </Tag>
                </Explain>
              )}
              {o.story && o.group && <Tag>{o.group}</Tag>}
              {!!o.trunkPieces?.length && (
                <Explain why="Some of its pieces are taken off when it’s worn from Saved Outfits; a car trunk keeps them.">
                  <Tag>Trunk pieces</Tag>
                </Explain>
              )}
            </span>
            {tone === 'has' && !on ? null : onToggle ? (
              <AddButton on={on} onClick={onToggle} label={on ? `Don’t add ${name}` : `Add ${name}`} />
            ) : (
              <Explain why={status}>
                <AddButton on={false} onClick={() => {}} disabled label={`Add ${name}`} />
              </Explain>
            )}
          </div>
        </div>
      </div>
    </motion.li>
  );
}

/** The outfit's pieces with their pictures and names, beside the 3D preview. */
function PieceList({ o, who, thumbs }: { o: OOutfit; who: Who; thumbs: Thumbs | null }) {
  const gs = o.garments ?? [];
  if (!gs.length) return <p className="text-[13.5px] text-muted-foreground">No garments: an outfit with nothing on.</p>;
  return (
    <div className="flex flex-col gap-2.5">
      <span className="text-[14px] font-medium">{gs.length} pieces</span>
      <ul className="grid grid-cols-3 gap-2">
        {gs.map((g) => {
          const u = thumbs?.url(who, g.id) ?? null;
          return (
            <li key={g.id} title={g.n ? g.n : `Piece ${g.id.toUpperCase()}${g.catalog ? (g.owned ? ' · in the wardrobe' : ' · added to the wardrobe') : ' · costume piece'}`}>
              <span className="thumb-bg grid aspect-square w-full place-items-center overflow-hidden rounded-lg">
                <Thumb src={u} alt="" className="size-full" fallback={<Shirt className="size-4 text-white/60" strokeWidth={1.5} />} />
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
