import { Check, Crosshair, Package, Pill, Plus } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { Button } from '../../components/ui';
import { Chip } from '../../kit/Page';
import { pop, rise, stagger } from '../../kit/motion';
import { weaponPic } from '../../lib/art';
import { cn } from '../../lib/cn';
import { whoName, WHO, type Who } from '../../lib/draft';
import { useLoad } from '../../lib/engine';
import { q } from '../../lib/sg';
import { ExperimentalTag, Group, List, Loading, MoreOptions, PickRow, QuickCard, QuickPicks, Unavailable, WhoSwitch, Why, type TabProps } from './common';
import { GunParts, type GunCatalog, type GunInv } from './GunParts';

type Gun = { id: string; name: string; label: string; kind: string; fromName?: string };
/** A standout weapon (engine guns.py STANDOUT WEAPONS): a reward or ex-con finish of a gun, written as picking it up does. */
type StandoutGun = { id: string; label: string; gun: string; gunLabel: string; name: string; state: 'ready' | 'needs_gun' | 'layout'; ps5Tested?: boolean; story?: boolean; needs: Who[] };
type SlotDetail = {
  guns: {
    characters: { key: Who; name: string; problem: string | null; offered: Gun[]; owned: Gun[]; experimental?: Gun[]; copyable?: Gun[] }[];
    standout?: { active: Who | null; problem: string | null; owned: number; weapons: StandoutGun[] } | null;
  } | null;
  missingAmmo?: { characters: { key: Who; problem: string | null; missing: { id: string; label: string; full: number }[] }[] } | null;
  consumables: { characters: { key: Who; problem: string | null; consumables: { id: string; label: string; value: number; max: number; state: string }[] }[] } | null;
  ammo: { inv: number; idx: number; label: string; value: number; full: number | null; max: number }[];
};

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

export function Weapons({ slot, draft, setDraft, art, safe }: TabProps) {
  const { data, error, loading } = useLoad<SlotDetail>('/api/slot' + q(slot.file));
  const inv = useLoad<GunInv & { variantStates?: { count: number; owned?: number; problem: string | null } | null }>('/api/items' + q(slot.file));
  const catalog = useLoad<GunCatalog>('/api/items/catalog');
  const [who, setWho] = useState<Who>('lucia');
  if (loading) return <Loading />;
  if (error || !data) return <Unavailable why={error} />;

  // Each character's guns. Experimental recipes and guns copied from the other character are offered with the
  // Experimental switch on and never twice: a gun the verified list has is left out of the other two, and a copy only
  // when no recipe adds it.
  const gunsOf = (w: Who) => {
    const g = data.guns?.characters.find((c) => c.key === w);
    const verified = new Set(g?.offered.map((x) => x.id));
    const expGuns = safe ? [] : (g?.experimental ?? []).filter((x) => !verified.has(x.id));
    const expIds = new Set(expGuns.map((x) => x.id));
    const copyGuns = safe ? [] : (g?.copyable ?? []).filter((x) => !verified.has(x.id) && !expIds.has(x.id));
    return { g, expGuns, expIds, copyGuns, all: [...(g?.offered ?? []), ...expGuns, ...copyGuns] };
  };
  const setGunsFor = (w: Who, ids: string[]) => {
    const { all, expIds, copyGuns } = gunsOf(w);
    setDraft((d) => ({
      ...d,
      guns: {
        ...d.guns,
        [w]: {
          ids,
          labels: ids.map((id) => all.find((x) => x.id === id)?.label ?? id),
          exp: ids.filter((id) => expIds.has(id)),
          copy: ids.filter((id) => copyGuns.some((x) => x.id === id)),
        },
      },
    }));
  };

  const { g, expGuns, expIds, copyGuns, all } = gunsOf(who);
  const picked = new Set(draft.guns[who]?.ids ?? []);
  const setGuns = (ids: string[]) => setGunsFor(who, ids);
  const plainIds = (g?.offered ?? []).map((x) => x.id);
  // A gun's name: the slot's lists first, then the catalogue's text.
  const gunName = (id: string) =>
    [...(g?.owned ?? []), ...all].find((x) => x.id === id)?.label ||
    catalog.data?.items.find((i) => i.id === id)?.t ||
    'Gun';
  const allPlain = plainIds.length > 0 && plainIds.every((id) => picked.has(id));
  const togglePick = (id: string) => setGuns(picked.has(id) ? [...picked].filter((x) => x !== id) : [...picked, id]);

  // "Every gun for both": the tested guns each character can still get, the same picks as Add all for each.
  const gunChars = WHO.filter((w) => {
    const x = gunsOf(w).g;
    return !!x && !x.problem && x.offered.length > 0;
  });
  const plainOf = (w: Who) => (gunsOf(w).g?.offered ?? []).map((x) => x.id);
  const everyOn = gunChars.length > 0 && gunChars.every((w) => plainOf(w).every((id) => draft.guns[w]?.ids.includes(id)));
  const carried = WHO.reduce((n, w) => {
    const x = gunsOf(w).g;
    return n + (x && !x.problem ? x.owned.length : 0);
  }, 0);
  const toAdd = gunChars.reduce((n, w) => n + plainOf(w).length, 0);
  const toggleEvery = () => {
    for (const w of gunChars) {
      const cur = draft.guns[w]?.ids ?? [];
      const plain = plainOf(w);
      setGunsFor(w, everyOn ? cur.filter((id) => !plain.includes(id)) : [...new Set([...cur, ...plain])]);
    }
  };

  // Only ammo types with a known full load: one without (rockets, spears, grenades, sticky bombs) would get 9,999, far past
  // anything the game holds, so it's left alone.
  const ammoLow = (data.ammo ?? []).filter((a) => a.full != null && a.value < a.full);
  const ammoOn = ammoLow.length > 0 && ammoLow.every((a) => draft.ammo[`${a.inv}:${a.idx}`]);
  const toggleAmmo = () =>
    setDraft((d) => {
      const ammo = { ...d.ammo };
      for (const a of ammoLow) {
        const k = `${a.inv}:${a.idx}`;
        if (ammoOn) delete ammo[k];
        else ammo[k] = { inv: a.inv, idx: a.idx, value: a.value, newValue: a.full!, label: `${a.label} (${a.inv === 0 ? 'Lucia' : 'Jason'})` };
      }
      return { ...d, ammo };
    });

  // Pockets: Adrenaline, Zombix, cigarettes and cigars, per character (the same pick as each character's own switch).
  const pocketsOf = (w: Who) => {
    const c = data.consumables?.characters.find((x) => x.key === w);
    const room = c?.consumables.filter((x) => x.state === 'add' || x.state === 'raise') ?? [];
    const why =
      !c || c.problem
        ? `${whoName(w)}’s pockets aren’t laid out the way the editor expects in this save, so they’re left alone. Saving again in the game later may fix it.`
        : `${whoName(w)} already carries the most of each: Adrenaline, Zombix, cigarettes and cigars. Use some in the game and they can be filled again.`;
    return { c, room, can: !!c && !c.problem && room.length > 0, why };
  };
  const pocketChars = WHO.filter((w) => pocketsOf(w).can);
  const pocketsOn = pocketChars.length > 0 && pocketChars.every((w) => !!draft.consumables[w]);
  const pocketLow = pocketChars.reduce((n, w) => n + pocketsOf(w).room.length, 0);
  const pocketNames = [...new Set(pocketChars.flatMap((w) => pocketsOf(w).room.map((x) => x.label)))];

  // What sits under "More options", and how many picks were made in there.
  const variantFix = !!inv.data?.variantStates?.count && !inv.data.variantStates.problem;
  const missingFor = WHO.filter((w) => {
    const c = data.missingAmmo?.characters.find((x) => x.key === w);
    return !!c && !c.problem && c.missing.length > 0;
  });
  const extraGuns = g && !g.problem ? expGuns.length + copyGuns.length : 0;
  const moreGroups = 1 + (extraGuns ? 1 : 0) + (data.guns?.standout ? 1 : 0) + 1;
  const morePicked =
    (draft.fixVariants ? 1 : 0) +
    WHO.filter((w) => draft.missingAmmo?.[w]).length +
    [...picked].filter((id) => expIds.has(id) || copyGuns.some((x) => x.id === id)).length +
    (draft.standoutWeapons?.ids.length ?? 0) +
    Object.values(draft.items).filter((i) => i.gun).length;
  const other = who === 'lucia' ? 'jason' : 'lucia';

  return (
    <motion.div variants={stagger(0.06)} initial="initial" animate="enter" className="flex w-full max-w-[880px] flex-col gap-10">
      {/* 1. The picks most players come for */}
      <motion.div variants={rise}>
        <QuickPicks className="sm:[&>*:last-child:nth-child(odd)]:col-span-2">
          <QuickCard
            icon={Package}
            title="Refill all ammo"
            now={ammoLow.length ? `${plural(ammoLow.length, 'ammo type')} below full` : 'All full'}
            after="All full"
            note={ammoLow.length ? 'Every ammo type Lucia and Jason carry, to a full load.' : undefined}
            on={ammoOn}
            onToggle={toggleAmmo}
            disabled={!ammoLow.length}
            why={
              data.ammo?.length
                ? 'Every ammo type both characters carry is already full. Nothing to refill.'
                : 'Neither character carries any ammo in this save. Buy some in the game, save, then copy your saves again.'
            }
          />
          <QuickCard
            icon={Pill}
            title="Fill both pockets"
            now={pocketLow ? `${plural(pocketLow, 'item')} not full` : 'All full'}
            after="All full"
            note={pocketChars.length ? `${pocketNames.join(', ')}, to the most ${pocketChars.length === 2 ? 'Lucia and Jason' : whoName(pocketChars[0])} can carry.` : undefined}
            on={pocketsOn}
            onToggle={() => setDraft((d) => ({ ...d, consumables: { ...d.consumables, ...Object.fromEntries(pocketChars.map((w) => [w, !pocketsOn])) } }))}
            disabled={!pocketChars.length}
            why={WHO.map((w) => pocketsOf(w).why).join(' ')}
          />
          <QuickCard
            icon={Crosshair}
            title="Every gun for both"
            now={`${plural(carried, 'gun')} carried`}
            after={`${plural(carried + toAdd, 'gun')} carried`}
            note={
              gunChars.length
                ? `Adds ${gunChars.map((w) => `${plural(plainOf(w).length, 'gun')} for ${whoName(w)}`).join(' and ')}, the way the game adds one you buy. Guns come without ammo.`
                : undefined
            }
            on={everyOn}
            onToggle={toggleEvery}
            disabled={!gunChars.length}
            why={data.guns ? 'Lucia and Jason already have every tested gun the editor can add.' : 'Guns can’t be read in this save. The rest of the editor still works.'}
          />
        </QuickPicks>
      </motion.div>

      {/* 2. Guns, one character at a time */}
      <motion.div variants={rise}>
        <Group
          title="Guns"
          count={g && !g.problem ? `${g.owned.length} carried` : undefined}
          note="Added the way the game adds a gun you buy, with its standard parts. Guns come without ammo: refill it here next time, or buy some."
          action={<WhoSwitch who={who} onWho={setWho} />}
        >
          {!g || g.problem ? (
            <Unavailable
              why={
                g?.problem
                  ? `${whoName(who)}’s inventory isn’t laid out the way the editor expects, so no guns are added to it. Play on a little, save in the game, then copy your saves again.`
                  : 'Guns can’t be read in this save. The rest of the editor still works.'
              }
            />
          ) : (
            <>
              {g.offered.length === 0 ? (
                <Why>
                  {whoName(who)} already has every tested gun the editor can add.{all.length ? ' More are under More options.' : ' Nothing to do here.'}
                </Why>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[14px] text-muted-foreground">
                    {plural(g.offered.length, 'gun')} {whoName(who)} can get
                    {picked.size > 0 && <span className="font-medium text-select"> · {plainIds.filter((id) => picked.has(id)).length} picked</span>}
                  </span>
                  <Button variant="secondary" size="sm" onClick={() => setGuns(allPlain ? [...picked].filter((id) => !plainIds.includes(id)) : [...new Set([...picked, ...plainIds])])}>
                    {allPlain ? 'Remove all' : `Add all ${plainIds.length}`}
                  </Button>
                </div>
              )}
              <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                {g.offered.map((gun) => (
                  <GunCard key={gun.id} pic={weaponPic(art, gun.name, gun.label)} title={gun.label || 'Unnamed weapon'} sub={gun.kind} on={picked.has(gun.id)} onToggle={() => togglePick(gun.id)} />
                ))}
                {g.owned.map((gun) => (
                  <GunCard key={`own-${gun.id}`} pic={weaponPic(art, gun.name, gun.label)} title={gun.label || 'Unnamed weapon'} sub={gun.kind} owned />
                ))}
              </ul>
            </>
          )}
        </Group>
      </motion.div>

      {/* 3. Everything else */}
      <motion.div variants={rise}>
        <MoreOptions id="weapons" count={moreGroups} picked={morePicked}>
          <div className="flex flex-col gap-10">
            <Group title="Pockets, fixes and extra ammo">
              <List className="px-5 py-2">
                {WHO.map((w) => {
                  const p = pocketsOf(w);
                  return (
                    <PickRow
                      key={w}
                      title={`Fill ${whoName(w)}'s pockets`}
                      note={p.can ? p.room.map((x) => `${x.label} ${x.value} → ${x.max}`).join(' · ') : undefined}
                      on={!!draft.consumables[w]}
                      disabled={!p.can}
                      why={p.why}
                      onToggle={() => setDraft((d) => ({ ...d, consumables: { ...d.consumables, [w]: !d.consumables[w] } }))}
                    />
                  );
                })}
                {variantFix && (
                  <PickRow
                    title="Make weapon variants equippable"
                    note={`${inv.data!.variantStates!.count} weapon variant${inv.data!.variantStates!.count === 1 ? '' : 's'} the characters own won’t show in the weapon locker yet. This sets them to owned, the way the game does for a variant you buy. Tested on a PS5.`}
                    on={!!draft.fixVariants}
                    onToggle={() => setDraft((d) => ({ ...d, fixVariants: d.fixVariants ? undefined : true }))}
                  />
                )}
                {missingFor.map((w) => {
                  const c = data.missingAmmo!.characters.find((x) => x.key === w)!;
                  return (
                    <PickRow
                      key={`m-${w}`}
                      title={`Give ${whoName(w)} the ammo types ${w === 'lucia' ? 'she' : 'he'} doesn’t carry`}
                      tag={<ExperimentalTag />}
                      note={`${c.missing.map((x) => x.label.replace(/ ammo$/i, '')).join(', ')}, each at a full load. Not tested on a PS5 yet.`}
                      on={!!draft.missingAmmo?.[w]}
                      disabled={safe}
                      why="Turn on Experimental features at the top to use this."
                      onToggle={() => setDraft((d) => ({ ...d, missingAmmo: { ...d.missingAmmo, [w]: !d.missingAmmo?.[w] } }))}
                    />
                  );
                })}
              </List>
            </Group>

            {g && !g.problem && (extraGuns > 0 || (safe && ((g.experimental?.length ?? 0) > 0 || (g.copyable?.length ?? 0) > 0))) && (
              <Group title={`More guns for ${whoName(who)}`} action={<ExperimentalTag />}>
                {safe ? (
                  <Why>Turn on Experimental features at the top for more guns, and to copy guns from the other character.</Why>
                ) : (
                  <div className="flex flex-col gap-8">
                    {expGuns.length > 0 && (
                      <div className="flex flex-col gap-3">
                        <Why>Added with the parts the game gave them in other players’ saves. Not tested on a PS5 yet.</Why>
                        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                          {expGuns.map((gun) => (
                            <GunCard key={gun.id} pic={weaponPic(art, gun.name, gun.label)} title={gun.label || 'Unnamed weapon'} sub={gun.kind} on={picked.has(gun.id)} onToggle={() => togglePick(gun.id)} />
                          ))}
                        </ul>
                      </div>
                    )}
                    {copyGuns.length > 0 && (
                      <div className="flex flex-col gap-3">
                        <h4 className="text-[15px] font-semibold">Copy from {whoName(other)}</h4>
                        <Why>
                          Guns {whoName(other)} carries, copied with their attachments. {whoName(other)} keeps them too. Not tested on a PS5 yet.
                        </Why>
                        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                          {copyGuns.map((gun) => (
                            <GunCard key={gun.id} pic={weaponPic(art, gun.name, gun.label)} title={gun.label || 'Unnamed weapon'} sub={gun.kind} on={picked.has(gun.id)} onToggle={() => togglePick(gun.id)} />
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </Group>
            )}

            {data.guns?.standout && <StandoutWeapons so={data.guns.standout} draft={draft} setDraft={setDraft} safe={safe} art={art} />}

            {inv.data && catalog.data && !safe ? (
              <GunParts who={who} catalog={catalog.data} inv={inv.data} gunName={gunName} draft={draft} setDraft={setDraft} safe={safe} />
            ) : safe ? (
              <Group title="Attachments, camos and kits" action={<ExperimentalTag />}>
                <Why>Turn on Experimental features at the top to add attachments, camos and kits to the guns you own.</Why>
              </Group>
            ) : null}
          </div>
        </MoreOptions>
      </motion.div>
    </motion.div>
  );
}

/**
 * One gun in a grid: its picture, name and kind, and Add, which turns into Added ✓ (press again to undo). `owned`: a gun
 * the character already carries, shown quietly with a Carried mark and nothing to press.
 */
function GunCard({ pic, title, sub, on = false, onToggle, owned, tags }: { pic: string | null; title: string; sub?: string; on?: boolean; onToggle?: () => void; owned?: boolean; tags?: ReactNode }) {
  const body = (
    <>
      <span className={cn('grid h-20 place-items-center rounded-xl bg-subtle', owned && 'opacity-60')}>
        {pic ? <img src={pic} alt="" className="max-h-16 w-auto max-w-[85%] object-contain" loading="lazy" /> : <Crosshair className="size-6 text-muted-foreground" strokeWidth={1.5} />}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5 px-1">
        <span className={cn('truncate text-[15px] font-medium tracking-[-0.005em]', owned && 'text-muted-foreground')} title={title}>
          {title}
        </span>
        {sub && <span className="truncate text-[13px] text-muted-foreground">{sub}</span>}
      </span>
      {tags && <span className="flex flex-wrap gap-1.5 px-1">{tags}</span>}
      <span className="mt-auto px-1 pb-0.5">
        {owned ? (
          <Chip tone="ok" icon={Check}>
            Carried
          </Chip>
        ) : (
          <span
            className={cn(
              'inline-flex h-8 min-w-[92px] items-center justify-center rounded-full border px-3.5 text-[13px] font-medium transition-colors duration-200',
              on ? 'border-transparent bg-select-soft text-select' : 'border-line-strong bg-panel text-foreground shadow-[0_1px_2px_rgb(16_24_40/0.05)] group-hover:bg-subtle',
            )}
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={on ? 'on' : 'off'} variants={pop} initial="initial" animate="enter" exit="exit" className="inline-flex items-center gap-1.5">
                {on ? <Check className="size-4" strokeWidth={2.5} /> : <Plus className="size-4" />}
                {on ? 'Added' : 'Add'}
              </motion.span>
            </AnimatePresence>
          </span>
        )}
      </span>
    </>
  );
  const box = 'flex h-full w-full flex-col gap-3 rounded-2xl border bg-panel p-3 text-left transition-[border-color,box-shadow] duration-300';
  return (
    <li>
      {owned ? (
        <div className={cn(box, 'border-line')}>{body}</div>
      ) : (
        <button
          type="button"
          aria-pressed={on}
          aria-label={on ? `Added: ${title}. Press to undo` : `Add ${title}`}
          onClick={onToggle}
          className={cn('group', box, on ? 'border-primary ring-4 ring-select-soft' : 'border-line shadow-[var(--glass-shadow)] hover:border-line-strong hover:shadow-[var(--lift-1)]')}
        >
          {body}
        </button>
      )}
    </li>
  );
}

/**
 * Standout weapons (Save Garage 1.53.1+, engine guns.py STANDOUT WEAPONS; vyriith, #156; 1.56.0 adds Gil's Kalinga .50):
 * the reward and ex-con finishes of the game's award catalogue, each written the way picking it up in the world writes
 * it: the kit under its gun for each character that lacks it (equipped on the character the save was made as) and its
 * award id. The guns edit's `standout`. Experimental.
 */
function StandoutWeapons({ so, draft, setDraft, safe, art }: { so: NonNullable<NonNullable<SlotDetail['guns']>['standout']>; draft: TabProps['draft']; setDraft: TabProps['setDraft']; safe: boolean; art: TabProps['art'] }) {
  const ready = so.weapons.filter((w) => w.state === 'ready');
  const needs = so.weapons.filter((w) => w.state === 'needs_gun');
  const odd = so.weapons.filter((w) => w.state === 'layout');
  const picked = new Set((draft.standoutWeapons?.ids ?? []).filter((id) => ready.some((w) => w.id === id)));
  const set = (ids: string[]) =>
    setDraft((d) => ({ ...d, standoutWeapons: ids.length ? { ids, labels: Object.fromEntries(ids.map((id) => [id, so.weapons.find((w) => w.id === id)?.label ?? id])) } : undefined }));
  const other = so.active === 'lucia' ? 'jason' : 'lucia';
  return (
    <Group
      title="Standout weapons"
      action={<ExperimentalTag />}
      note={
        so.problem
          ? undefined
          : `${ready.length === 1 ? '1 standout weapon can be added' : `${ready.length} standout weapons can be added`}${so.owned ? `. ${so.owned} already found` : ''}. Each one is written the way picking it up in the world writes it, for both characters.`
      }
    >
      {so.problem ? (
        <Unavailable
          why={
            so.problem === 'standout_character'
              ? 'This save doesn’t say which character it was made as, so standout weapons can’t be added to it. Try a save the game wrote itself.'
              : 'This save’s guns aren’t laid out the way the editor expects, so no standout weapons are added.'
          }
        />
      ) : safe ? (
        <Why>Standout weapons are experimental. Turn on Experimental features at the top to add them.</Why>
      ) : (
        <>
          <Why>
            Each finish goes under its gun, equipped for {so.active ? whoName(so.active) : 'the character the save was made as'} and in the locker for {so.active ? whoName(other) : 'the other one'}. The ones tagged Tested on a PS5 have shown up there this way; the rest aren’t tested on a PS5 yet. Keep a backup of the save.
          </Why>
          {ready.length > 0 ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-[14px] text-muted-foreground">{picked.size ? `${picked.size} picked` : 'None picked yet.'}</span>
                <span className="flex items-center gap-2">
                  {picked.size > 0 && (
                    <Button variant="ghost" size="sm" onClick={() => set([])}>
                      Clear
                    </Button>
                  )}
                  {picked.size < ready.length && (
                    <Button variant="secondary" size="sm" onClick={() => set(ready.map((w) => w.id))}>
                      Pick all {ready.length}
                    </Button>
                  )}
                </span>
              </div>
              <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                {ready.map((w) => {
                  const on = picked.has(w.id);
                  return (
                    <GunCard
                      key={w.id}
                      pic={weaponPic(art, w.name, w.gunLabel)}
                      title={w.label}
                      sub={w.gunLabel}
                      on={on}
                      onToggle={() => set(on ? [...picked].filter((x) => x !== w.id) : [...picked, w.id])}
                      tags={
                        w.ps5Tested || w.story ? (
                          <>
                            {w.ps5Tested && <ExperimentalTag label="Tested on a PS5" />}
                            {w.story && <ExperimentalTag label="Story weapon" />}
                          </>
                        ) : undefined
                      }
                    />
                  );
                })}
              </ul>
            </>
          ) : (
            <Why>{so.owned ? 'Lucia and Jason already have every standout weapon that can be added here.' : 'No standout weapons can be added to this save.'}</Why>
          )}
          {needs.length > 0 && (
            <Why>
              These need their gun first, for {needs.some((w) => w.needs.length > 1) ? 'Lucia, Jason or both' : 'one of them'}: {needs.map((w) => `${w.label} (the ${w.gunLabel}${w.needs.length ? `, for ${w.needs.map(whoName).join(' and ')}` : ''})`).join(', ')}. Add the gun above, save, then open the save here again.
            </Why>
          )}
          {odd.length > 0 && <Why>These can’t be added, because the gun they go under isn’t laid out the way the game writes it: {odd.map((w) => w.label).join(', ')}.</Why>}
        </>
      )}
    </Group>
  );
}
